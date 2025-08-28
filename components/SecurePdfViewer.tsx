"use client";
import Image from "next/image";
import { useEffect, useState } from "react";

export default function SecurePdfViewer() {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState<string>("Loading...");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPage = async (page: number) => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`/api/pdf?page=${page}`);

      if (!response.ok) {
        throw new Error(`Failed to load page ${page}`);
      }

      const totalPages = response.headers.get("total-pages");
      if (totalPages) {
        setTotalPages(totalPages);
      }

      const blob = await response.blob();
      const imageUrl = URL.createObjectURL(blob);
      setImageUrl(imageUrl);
      setCurrentPage(page);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load page");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPage(1);
  }, []);

  const goToPage = (page: number) => {
    if (page >= 1) {
      fetchPage(page);
    }
  };

  return (
    <div className="container mx-auto py-8">
      <h1 className="text-3xl font-bold text-center mb-8">Secure PDF Viewer</h1>

      <div className="flex flex-col items-center space-y-4">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-600">{error}</p>
          </div>
        )}

        {loading && (
          <div className="flex items-center space-x-2">
            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
            <span>Loading page {currentPage}...</span>
          </div>
        )}

        {imageUrl && !loading && (
          <div className="border border-gray-300 shadow-lg">
            <Image
              src={imageUrl}
              alt={`PDF Page ${currentPage}`}
              width={800}
              height={1000}
              unoptimized
              className="max-w-full h-auto"
            />
          </div>
        )}

        <div className="flex items-center space-x-4">
          <button
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage <= 1 || loading}
            className="px-4 py-2 bg-blue-500 text-white rounded disabled:bg-gray-300"
          >
            Previous Page
          </button>

          <span className="text-sm">
            Page {currentPage} / {totalPages}
          </span>

          <button
            onClick={() => goToPage(currentPage + 1)}
            disabled={loading}
            className="px-4 py-2 bg-blue-500 text-white rounded disabled:bg-gray-300"
          >
            Next Page
          </button>
        </div>
      </div>
    </div>
  );
}
