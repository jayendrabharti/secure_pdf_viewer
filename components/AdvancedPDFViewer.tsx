"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { VariableSizeList as List } from "react-window";
import InfiniteLoader from "react-window-infinite-loader";
import { motion, AnimatePresence } from "framer-motion";
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Loader2,
  HelpCircle,
} from "lucide-react";

interface PageData {
  pageNumber: number;
  imageUrl: string | null;
  loading: boolean;
  error: string | null;
}

interface AdvancedPDFViewerProps {
  className?: string;
}

const AdvancedPDFViewer: React.FC<AdvancedPDFViewerProps> = ({
  className = "",
}) => {
  const [totalPages, setTotalPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [pages, setPages] = useState<Map<number, PageData>>(new Map());
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [jumpToPage, setJumpToPage] = useState<string>("");
  const [viewMode, setViewMode] = useState<"single" | "continuous">(
    "continuous"
  );
  const [windowHeight, setWindowHeight] = useState<number>(800);
  const [showKeyboardHelp, setShowKeyboardHelp] = useState<boolean>(false);

  const listRef = useRef<List>(null);
  const itemHeights = useRef<Map<number, number>>(new Map());

  // Handle window resize
  useEffect(() => {
    const updateWindowHeight = () => {
      setWindowHeight(window.innerHeight);
    };

    updateWindowHeight();
    window.addEventListener("resize", updateWindowHeight);
    return () => window.removeEventListener("resize", updateWindowHeight);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent default if we handle the key
      if (e.target instanceof HTMLInputElement) return; // Don't interfere with input fields

      switch (e.key) {
        case "ArrowLeft":
        case "ArrowUp":
          e.preventDefault();
          goToPage(currentPage - 1);
          break;
        case "ArrowRight":
        case "ArrowDown":
          e.preventDefault();
          goToPage(currentPage + 1);
          break;
        case "Home":
          e.preventDefault();
          goToPage(1);
          break;
        case "End":
          e.preventDefault();
          goToPage(totalPages);
          break;
        case "+":
        case "=":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            handleZoomIn();
          }
          break;
        case "-":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            handleZoomOut();
          }
          break;
        case "0":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            setZoom(1);
          }
          break;
        case "r":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            handleRotate();
          }
          break;
        case "Escape":
          setIsSidebarOpen(false);
          setShowKeyboardHelp(false);
          break;
        case "F1":
        case "?":
          e.preventDefault();
          setShowKeyboardHelp(!showKeyboardHelp);
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentPage, totalPages, zoom]);

  // Load a specific page
  const loadPage = useCallback(
    async (pageNum: number): Promise<void> => {
      if (pages.has(pageNum) && pages.get(pageNum)!.imageUrl) return;

      setPages(
        (prev) =>
          new Map(
            prev.set(pageNum, {
              pageNumber: pageNum,
              imageUrl: null,
              loading: true,
              error: null,
            })
          )
      );

      try {
        const response = await fetch(`/api/pdf?page=${pageNum}`);

        if (!response.ok) {
          throw new Error(`Failed to load page ${pageNum}`);
        }

        // Get total pages from headers
        const totalPagesHeader = response.headers.get("total-pages");
        if (totalPagesHeader && totalPages === 0) {
          setTotalPages(parseInt(totalPagesHeader, 10));
        }

        const blob = await response.blob();
        const imageUrl = URL.createObjectURL(blob);

        setPages(
          (prev) =>
            new Map(
              prev.set(pageNum, {
                pageNumber: pageNum,
                imageUrl,
                loading: false,
                error: null,
              })
            )
        );
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Failed to load page";
        setPages(
          (prev) =>
            new Map(
              prev.set(pageNum, {
                pageNumber: pageNum,
                imageUrl: null,
                loading: false,
                error: errorMessage,
              })
            )
        );
      }
    },
    [pages, totalPages]
  );

  // Initialize - load first page to get total pages
  useEffect(() => {
    loadPage(1);
  }, []);

  // Zoom controls
  const handleZoomIn = () => setZoom((prev) => Math.min(prev + 0.25, 3));
  const handleZoomOut = () => setZoom((prev) => Math.max(prev - 0.25, 0.5));
  const handleRotate = () => setRotation((prev) => (prev + 90) % 360);

  // Page navigation
  const goToPage = (pageNum: number) => {
    if (pageNum >= 1 && pageNum <= totalPages) {
      setCurrentPage(pageNum);
      loadPage(pageNum);

      if (viewMode === "continuous" && listRef.current) {
        listRef.current.scrollToItem(pageNum - 1, "start");
      }
    }
  };

  // Handle jump to page
  const handleJumpToPage = () => {
    const pageNum = parseInt(jumpToPage, 10);
    if (!isNaN(pageNum)) {
      goToPage(pageNum);
      setJumpToPage("");
    }
  };

  // Check if page is loaded
  const isItemLoaded = (index: number): boolean => {
    const pageData = pages.get(index + 1);
    return Boolean(
      pageData && (pageData.imageUrl !== null || pageData.error !== null)
    );
  };

  // Load more items for infinite scroll
  const loadMoreItems = async (startIndex: number, stopIndex: number) => {
    const promises = [];
    for (let i = startIndex; i <= stopIndex; i++) {
      if (!isItemLoaded(i)) {
        promises.push(loadPage(i + 1));
      }
    }
    await Promise.all(promises);
  };

  // Preload adjacent pages for better UX
  useEffect(() => {
    if (currentPage > 0 && totalPages > 0) {
      // Preload current page and adjacent pages
      const pagesToPreload = [
        currentPage - 1,
        currentPage,
        currentPage + 1,
        currentPage + 2,
      ].filter((page) => page >= 1 && page <= totalPages);

      pagesToPreload.forEach((page) => {
        if (
          !pages.has(page) ||
          (!pages.get(page)!.imageUrl && !pages.get(page)!.loading)
        ) {
          loadPage(page);
        }
      });
    }
  }, [currentPage, totalPages, loadPage]);

  // Get item height for virtual scrolling
  const getItemSize = (index: number) => {
    const cached = itemHeights.current.get(index);
    if (cached) return cached * zoom;
    return 800 * zoom; // Default height
  };

  // Page component for virtual list
  const PageItem = ({
    index,
    style,
  }: {
    index: number;
    style: React.CSSProperties;
  }) => {
    const pageNum = index + 1;
    const pageData = pages.get(pageNum);

    const handleImageLoad = (event: React.SyntheticEvent<HTMLImageElement>) => {
      const img = event.currentTarget;
      itemHeights.current.set(index, img.naturalHeight);
    };

    if (!pageData) {
      return (
        <div
          style={style}
          className="flex items-center justify-center bg-gray-100 border-b"
        >
          <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
        </div>
      );
    }

    if (pageData.loading) {
      return (
        <div
          style={style}
          className="flex flex-col items-center justify-center bg-gray-100 border-b p-8"
        >
          <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-2" />
          <span className="text-gray-600">Loading page {pageNum}...</span>
        </div>
      );
    }

    if (pageData.error) {
      return (
        <div
          style={style}
          className="flex flex-col items-center justify-center bg-red-50 border-b p-8"
        >
          <div className="text-red-600 text-center">
            <p className="font-semibold">Error loading page {pageNum}</p>
            <p className="text-sm">{pageData.error}</p>
            <button
              onClick={() => loadPage(pageNum)}
              className="mt-2 px-3 py-1 bg-red-600 text-white rounded text-sm hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }

    return (
      <motion.div
        style={style}
        className="flex flex-col items-center bg-white border-b p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
      >
        <div className="relative mb-2">
          <img
            src={pageData.imageUrl!}
            alt={`Page ${pageNum}`}
            onLoad={handleImageLoad}
            className="shadow-lg border border-gray-200"
            style={{
              transform: `scale(${zoom}) rotate(${rotation}deg)`,
              transformOrigin: "center",
              transition: "transform 0.2s ease",
              maxWidth: "100%",
              height: "auto",
            }}
          />
          <div className="absolute top-2 left-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded text-sm">
            Page {pageNum}
          </div>
        </div>
      </motion.div>
    );
  };

  return (
    <div className={`flex h-screen bg-gray-100 ${className}`}>
      {/* Keyboard shortcuts help modal */}
      <AnimatePresence>
        {showKeyboardHelp && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
            onClick={() => setShowKeyboardHelp(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-lg p-6 m-4 max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold">Keyboard Shortcuts</h3>
                <button
                  onClick={() => setShowKeyboardHelp(false)}
                  className="p-1 hover:bg-gray-100 rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>Next/Previous Page</span>
                  <span className="text-gray-500">← → ↑ ↓</span>
                </div>
                <div className="flex justify-between">
                  <span>First/Last Page</span>
                  <span className="text-gray-500">Home / End</span>
                </div>
                <div className="flex justify-between">
                  <span>Zoom In/Out</span>
                  <span className="text-gray-500">Ctrl + / Ctrl -</span>
                </div>
                <div className="flex justify-between">
                  <span>Reset Zoom</span>
                  <span className="text-gray-500">Ctrl 0</span>
                </div>
                <div className="flex justify-between">
                  <span>Rotate</span>
                  <span className="text-gray-500">Ctrl R</span>
                </div>
                <div className="flex justify-between">
                  <span>Toggle Help</span>
                  <span className="text-gray-500">F1 / ?</span>
                </div>
                <div className="flex justify-between">
                  <span>Close Panels</span>
                  <span className="text-gray-500">Esc</span>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Sidebar */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ x: -300 }}
            animate={{ x: 0 }}
            exit={{ x: -300 }}
            className="w-80 bg-white shadow-lg border-r border-gray-200 flex flex-col"
          >
            <div className="p-4 border-b">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold">PDF Navigator</h2>
                <button
                  onClick={() => setIsSidebarOpen(false)}
                  className="p-1 hover:bg-gray-100 rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Jump to page */}
              <div className="flex space-x-2">
                <input
                  type="number"
                  placeholder="Go to page..."
                  value={jumpToPage}
                  onChange={(e) => setJumpToPage(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && handleJumpToPage()}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                  min="1"
                  max={totalPages}
                />
                <button
                  onClick={handleJumpToPage}
                  className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
                >
                  Go
                </button>
              </div>
            </div>

            {/* Page thumbnails and navigation */}
            <div className="flex-1 p-4 overflow-y-auto">
              <div className="mb-4">
                <p className="text-sm text-gray-600 mb-2">
                  Total Pages: {totalPages}
                </p>
                <p className="text-sm text-gray-600 mb-4">
                  Current Page: {currentPage}
                </p>

                {totalPages > 0 && (
                  <div className="w-full bg-gray-200 rounded-full h-2 mb-4">
                    <div
                      className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${(currentPage / totalPages) * 100}%` }}
                    ></div>
                  </div>
                )}
              </div>

              {/* Quick page navigation */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-gray-700 mb-2">
                  Quick Navigation
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => goToPage(1)}
                    className="p-2 text-sm bg-gray-100 hover:bg-gray-200 rounded"
                    disabled={currentPage === 1}
                  >
                    First Page
                  </button>
                  <button
                    onClick={() => goToPage(totalPages)}
                    className="p-2 text-sm bg-gray-100 hover:bg-gray-200 rounded"
                    disabled={currentPage === totalPages}
                  >
                    Last Page
                  </button>
                  <button
                    onClick={() => goToPage(Math.ceil(totalPages / 2))}
                    className="p-2 text-sm bg-gray-100 hover:bg-gray-200 rounded col-span-2"
                  >
                    Middle ({Math.ceil(totalPages / 2)})
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main viewer */}
      <div className="flex-1 flex flex-col">
        {/* Toolbar */}
        <div className="bg-white border-b border-gray-200 p-3 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 hover:bg-gray-100 rounded"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center space-x-1">
              <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                className="p-2 hover:bg-gray-100 rounded disabled:opacity-50"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <span className="px-3 py-1 bg-gray-100 rounded text-sm">
                {currentPage} / {totalPages}
              </span>

              <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage >= totalPages}
                className="p-2 hover:bg-gray-100 rounded disabled:opacity-50"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleZoomOut}
              disabled={zoom <= 0.5}
              className="p-2 hover:bg-gray-100 rounded disabled:opacity-50"
            >
              <ZoomOut className="w-5 h-5" />
            </button>

            <span className="px-3 py-1 bg-gray-100 rounded text-sm min-w-[60px] text-center">
              {Math.round(zoom * 100)}%
            </span>

            <button
              onClick={handleZoomIn}
              disabled={zoom >= 3}
              className="p-2 hover:bg-gray-100 rounded disabled:opacity-50"
            >
              <ZoomIn className="w-5 h-5" />
            </button>

            <button
              onClick={handleRotate}
              className="p-2 hover:bg-gray-100 rounded"
            >
              <RotateCw className="w-5 h-5" />
            </button>

            <div className="flex bg-gray-100 rounded">
              <button
                onClick={() => setViewMode("single")}
                className={`px-3 py-1 text-sm rounded-l ${
                  viewMode === "single"
                    ? "bg-blue-500 text-white"
                    : "text-gray-700"
                }`}
              >
                Single
              </button>
              <button
                onClick={() => setViewMode("continuous")}
                className={`px-3 py-1 text-sm rounded-r ${
                  viewMode === "continuous"
                    ? "bg-blue-500 text-white"
                    : "text-gray-700"
                }`}
              >
                Continuous
              </button>
            </div>

            <button
              onClick={() => setShowKeyboardHelp(true)}
              className="p-2 hover:bg-gray-100 rounded"
              title="Keyboard shortcuts (F1)"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content area */}
        <div className="flex-1 relative overflow-hidden">
          {error && (
            <div className="absolute inset-0 flex items-center justify-center bg-red-50">
              <div className="text-center text-red-600">
                <p className="font-semibold">Error loading PDF</p>
                <p className="text-sm">{error}</p>
              </div>
            </div>
          )}

          {viewMode === "continuous" && totalPages > 0 ? (
            <InfiniteLoader
              isItemLoaded={isItemLoaded}
              itemCount={totalPages}
              loadMoreItems={loadMoreItems}
            >
              {({ onItemsRendered, ref }: any) => (
                <List
                  ref={(list: any) => {
                    listRef.current = list;
                    ref(list);
                  }}
                  height={windowHeight - 80}
                  width="100%"
                  itemCount={totalPages}
                  itemSize={getItemSize}
                  onItemsRendered={onItemsRendered}
                  className="scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100"
                >
                  {PageItem}
                </List>
              )}
            </InfiniteLoader>
          ) : (
            // Single page view
            <div className="flex items-center justify-center h-full p-4">
              {totalPages > 0 && (
                <PageItem
                  index={currentPage - 1}
                  style={{
                    position: "relative",
                    width: "100%",
                    height: "auto",
                  }}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdvancedPDFViewer;
