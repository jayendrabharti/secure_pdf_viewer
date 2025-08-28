"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from "react";
import { VariableSizeList as List } from "react-window";
import InfiniteLoader from "react-window-infinite-loader";
import { motion, AnimatePresence } from "framer-motion";
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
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
  height: number;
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
  const [error, setError] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [jumpToPage, setJumpToPage] = useState<string>("");
  const [windowHeight, setWindowHeight] = useState<number>(800);
  const [showKeyboardHelp, setShowKeyboardHelp] = useState<boolean>(false);
  const [visibleRange, setVisibleRange] = useState<{
    start: number;
    stop: number;
  }>({ start: 0, stop: 0 });

  const listRef = useRef<List>(null);
  const itemHeights = useRef<Map<number, number>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);

  // Memoize constants to prevent recalculations
  const basePageHeight = useMemo(() => 800, []);
  const pageWidth = useMemo(() => 600, []);

  // Handle window resize with debouncing
  useEffect(() => {
    let timeoutId: NodeJS.Timeout;

    const updateWindowHeight = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        setWindowHeight(window.innerHeight);
      }, 100);
    };

    updateWindowHeight();
    window.addEventListener("resize", updateWindowHeight);
    return () => {
      window.removeEventListener("resize", updateWindowHeight);
      clearTimeout(timeoutId);
    };
  }, []);

  // Optimized load page function with priority
  const loadPage = useCallback(
    async (pageNum: number, priority: boolean = false): Promise<void> => {
      if (pages.has(pageNum) && pages.get(pageNum)!.imageUrl) return;

      // Set loading state
      setPages((prev) => {
        const newPages = new Map(prev);
        newPages.set(pageNum, {
          pageNumber: pageNum,
          imageUrl: null,
          loading: true,
          error: null,
          height: basePageHeight,
        });
        return newPages;
      });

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

        // Create image to get dimensions
        const img = new Image();
        img.onload = () => {
          const aspectRatio = img.naturalHeight / img.naturalWidth;
          const calculatedHeight = pageWidth * aspectRatio;

          setPages((prev) => {
            const newPages = new Map(prev);
            newPages.set(pageNum, {
              pageNumber: pageNum,
              imageUrl,
              loading: false,
              error: null,
              height: calculatedHeight,
            });
            return newPages;
          });

          // Cache the height
          itemHeights.current.set(pageNum - 1, calculatedHeight);

          // Recalculate list layout
          if (listRef.current) {
            listRef.current.resetAfterIndex(pageNum - 1);
          }
        };
        img.src = imageUrl;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Failed to load page";
        setPages((prev) => {
          const newPages = new Map(prev);
          newPages.set(pageNum, {
            pageNumber: pageNum,
            imageUrl: null,
            loading: false,
            error: errorMessage,
            height: basePageHeight,
          });
          return newPages;
        });
      }
    },
    [pages, totalPages, basePageHeight, pageWidth]
  );

  // Initialize - load first page
  useEffect(() => {
    if (totalPages === 0) {
      loadPage(1, true);
    }
  }, [loadPage, totalPages]);

  // Prioritize visible pages
  useEffect(() => {
    const { start, stop } = visibleRange;

    // Load visible pages first (high priority)
    for (let i = start; i <= stop; i++) {
      const pageNum = i + 1;
      if (
        pageNum <= totalPages &&
        (!pages.has(pageNum) ||
          (pages.get(pageNum)!.loading === false &&
            !pages.get(pageNum)!.imageUrl))
      ) {
        loadPage(pageNum, true);
      }
    }

    // Preload adjacent pages (low priority)
    setTimeout(() => {
      const preloadStart = Math.max(0, start - 2);
      const preloadStop = Math.min(totalPages - 1, stop + 2);

      for (let i = preloadStart; i <= preloadStop; i++) {
        if (i < start || i > stop) {
          // Only preload non-visible pages
          const pageNum = i + 1;
          if (pageNum <= totalPages && !pages.has(pageNum)) {
            loadPage(pageNum, false);
          }
        }
      }
    }, 500);
  }, [visibleRange, totalPages, pages, loadPage]);

  // Memoized zoom controls
  const zoomControls = useMemo(
    () => ({
      zoomIn: () => setZoom((prev) => Math.min(prev + 0.25, 3)),
      zoomOut: () => setZoom((prev) => Math.max(prev - 0.25, 0.5)),
      resetZoom: () => setZoom(1),
    }),
    []
  );

  const handleRotate = useCallback(() => {
    setRotation((prev) => (prev + 90) % 360);
  }, []);

  // Optimized page navigation
  const goToPage = useCallback(
    (pageNum: number) => {
      if (pageNum >= 1 && pageNum <= totalPages && pageNum !== currentPage) {
        setCurrentPage(pageNum);
        if (listRef.current) {
          listRef.current.scrollToItem(pageNum - 1, "center");
        }
        // High priority load for target page
        loadPage(pageNum, true);
      }
    },
    [totalPages, currentPage, loadPage]
  );

  // Memoized jump to page handler to prevent re-renders
  const handleJumpToPage = useCallback(() => {
    const pageNum = parseInt(jumpToPage, 10);
    if (!isNaN(pageNum)) {
      goToPage(pageNum);
      setJumpToPage("");
    }
  }, [jumpToPage, goToPage]);

  // Memoized item loaded check
  const isItemLoaded = useCallback(
    (index: number): boolean => {
      const pageData = pages.get(index + 1);
      return Boolean(
        pageData && (pageData.imageUrl !== null || pageData.error !== null)
      );
    },
    [pages]
  );

  // Optimized load more items
  const loadMoreItems = useCallback(
    async (startIndex: number, stopIndex: number) => {
      const promises = [];
      for (let i = startIndex; i <= stopIndex; i++) {
        if (!isItemLoaded(i)) {
          promises.push(loadPage(i + 1, false));
        }
      }
      await Promise.all(promises);
    },
    [isItemLoaded, loadPage]
  );

  // Memoized item size calculation
  const getItemSize = useCallback(
    (index: number) => {
      const pageData = pages.get(index + 1);
      if (pageData && pageData.height) {
        return pageData.height * zoom + 40; // Add padding
      }
      return basePageHeight * zoom + 40;
    },
    [pages, zoom, basePageHeight]
  );

  // Handle visible items change
  const handleItemsRendered = useCallback(
    ({
      visibleStartIndex,
      visibleStopIndex,
    }: {
      visibleStartIndex: number;
      visibleStopIndex: number;
    }) => {
      setVisibleRange({ start: visibleStartIndex, stop: visibleStopIndex });

      // Update current page based on visible center
      const centerIndex = Math.floor(
        (visibleStartIndex + visibleStopIndex) / 2
      );
      const centerPage = centerIndex + 1;
      if (
        centerPage !== currentPage &&
        centerPage >= 1 &&
        centerPage <= totalPages
      ) {
        setCurrentPage(centerPage);
      }
    },
    [currentPage, totalPages]
  );

  // Keyboard shortcuts with optimization
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;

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
            zoomControls.zoomIn();
          }
          break;
        case "-":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            zoomControls.zoomOut();
          }
          break;
        case "0":
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            zoomControls.resetZoom();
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
  }, [
    currentPage,
    totalPages,
    zoomControls,
    handleRotate,
    goToPage,
    showKeyboardHelp,
  ]);

  // Memoized page component to prevent unnecessary re-renders
  const PageItem = useMemo(
    () =>
      React.memo(
        ({ index, style }: { index: number; style: React.CSSProperties }) => {
          const pageNum = index + 1;
          const pageData = pages.get(pageNum);

          if (!pageData) {
            return (
              <div
                style={style}
                className="flex items-center justify-center bg-gray-50 border-b"
              >
                <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
              </div>
            );
          }

          if (pageData.loading) {
            return (
              <div
                style={style}
                className="flex flex-col items-center justify-center bg-gray-50 border-b p-8"
              >
                <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-2" />
                <span className="text-gray-600 text-sm">
                  Loading page {pageNum}...
                </span>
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
                  <p className="font-semibold text-sm">
                    Error loading page {pageNum}
                  </p>
                  <p className="text-xs">{pageData.error}</p>
                  <button
                    onClick={() => loadPage(pageNum, true)}
                    className="mt-2 px-3 py-1 bg-red-600 text-white rounded text-xs hover:bg-red-700"
                  >
                    Retry
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              style={style}
              className="flex flex-col items-center bg-white p-4"
            >
              <div className="relative shadow-lg">
                <img
                  src={pageData.imageUrl!}
                  alt={`Page ${pageNum}`}
                  className="border border-gray-300 max-w-full h-auto"
                  style={{
                    transform: `scale(${zoom}) rotate(${rotation}deg)`,
                    transformOrigin: "center",
                    transition: "transform 0.2s ease",
                    width: `${pageWidth}px`,
                  }}
                  draggable={false}
                />
                <div className="absolute top-2 left-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded text-xs">
                  {pageNum}
                </div>
              </div>
            </div>
          );
        }
      ),
    [pages, zoom, rotation, pageWidth, loadPage]
  );

  // Memoized toolbar to prevent re-renders
  const Toolbar = useMemo(
    () => (
      <div className="bg-white border-b border-gray-200 p-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-2 hover:bg-gray-100 rounded transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-1">
            <button
              onClick={() => goToPage(currentPage - 1)}
              disabled={currentPage <= 1}
              className="p-2 hover:bg-gray-100 rounded disabled:opacity-50 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <span className="px-3 py-1 bg-gray-100 rounded text-sm min-w-[80px] text-center">
              {currentPage} / {totalPages}
            </span>

            <button
              onClick={() => goToPage(currentPage + 1)}
              disabled={currentPage >= totalPages}
              className="p-2 hover:bg-gray-100 rounded disabled:opacity-50 transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={zoomControls.zoomOut}
            disabled={zoom <= 0.5}
            className="p-2 hover:bg-gray-100 rounded disabled:opacity-50 transition-colors"
          >
            <ZoomOut className="w-5 h-5" />
          </button>

          <span className="px-3 py-1 bg-gray-100 rounded text-sm min-w-[60px] text-center">
            {Math.round(zoom * 100)}%
          </span>

          <button
            onClick={zoomControls.zoomIn}
            disabled={zoom >= 3}
            className="p-2 hover:bg-gray-100 rounded disabled:opacity-50 transition-colors"
          >
            <ZoomIn className="w-5 h-5" />
          </button>

          <button
            onClick={handleRotate}
            className="p-2 hover:bg-gray-100 rounded transition-colors"
          >
            <RotateCw className="w-5 h-5" />
          </button>

          <button
            onClick={() => setShowKeyboardHelp(true)}
            className="p-2 hover:bg-gray-100 rounded transition-colors"
            title="Keyboard shortcuts (F1)"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
        </div>
      </div>
    ),
    [
      currentPage,
      totalPages,
      zoom,
      zoomControls,
      goToPage,
      handleRotate,
      isSidebarOpen,
    ]
  );

  return (
    <div
      className={`flex h-screen bg-gray-100 ${className}`}
      ref={containerRef}
    >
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
            className="w-80 bg-white shadow-lg border-r border-gray-200 flex flex-col z-10"
          >
            <div className="p-4 border-b">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold">Navigation</h2>
                <button
                  onClick={() => setIsSidebarOpen(false)}
                  className="p-1 hover:bg-gray-100 rounded"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Jump to page - Memoized input to prevent flickering */}
              {useMemo(
                () => (
                  <div className="flex space-x-2">
                    <input
                      type="number"
                      placeholder="Go to page..."
                      value={jumpToPage}
                      onChange={(e) => setJumpToPage(e.target.value)}
                      onKeyPress={(e) =>
                        e.key === "Enter" && handleJumpToPage()
                      }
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
                ),
                [jumpToPage, handleJumpToPage, totalPages]
              )}
            </div>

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

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-gray-700 mb-2">
                  Quick Navigation
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => goToPage(1)}
                    className="p-2 text-sm bg-gray-100 hover:bg-gray-200 rounded transition-colors"
                    disabled={currentPage === 1}
                  >
                    First
                  </button>
                  <button
                    onClick={() => goToPage(totalPages)}
                    className="p-2 text-sm bg-gray-100 hover:bg-gray-200 rounded transition-colors"
                    disabled={currentPage === totalPages}
                  >
                    Last
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main viewer */}
      <div className="flex-1 flex flex-col">
        {Toolbar}

        {/* Content area */}
        <div className="flex-1 relative overflow-hidden bg-gray-200">
          {error && (
            <div className="absolute inset-0 flex items-center justify-center bg-red-50">
              <div className="text-center text-red-600">
                <p className="font-semibold">Error loading PDF</p>
                <p className="text-sm">{error}</p>
              </div>
            </div>
          )}

          {totalPages > 0 && (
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
                  onItemsRendered={({
                    visibleStartIndex,
                    visibleStopIndex,
                    ...rest
                  }) => {
                    onItemsRendered({
                      visibleStartIndex,
                      visibleStopIndex,
                      ...rest,
                    });
                    handleItemsRendered({
                      visibleStartIndex,
                      visibleStopIndex,
                    });
                  }}
                  className="scrollbar-thin scrollbar-thumb-gray-400 scrollbar-track-gray-200"
                  overscanCount={2}
                >
                  {PageItem}
                </List>
              )}
            </InfiniteLoader>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdvancedPDFViewer;
