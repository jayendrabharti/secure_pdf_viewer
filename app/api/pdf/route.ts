import { NextRequest } from "next/server";
import puppeteer, { LaunchOptions } from "puppeteer-core";
import chromium from "@sparticuz/chromium";
import path from "path";
import fs from "fs";

export const GET = async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get("page") || "1", 10);

    // Get the PDF file path - in production, this should be from your secure storage
    const pdfPath = path.join(process.cwd(), "public", "dictionary.pdf");

    if (!fs.existsSync(pdfPath)) {
      return new Response("PDF not found", { status: 404 });
    }

    // Configure Puppeteer for Vercel
    const options: LaunchOptions = process.env.AWS_REGION
      ? {
          args: chromium.args,
          defaultViewport: { width: 1200, height: 1600 },
          executablePath: await chromium.executablePath(),
          headless: true,
        }
      : {
          args: [],
          executablePath:
            process.platform === "win32"
              ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
              : process.platform === "linux"
              ? "/usr/bin/google-chrome"
              : "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        };

    const browser = await puppeteer.launch(options);
    const browserPage = await browser.newPage();

    // Set viewport for consistent rendering
    await browserPage.setViewport({ width: 1200, height: 1600 });

    // Convert PDF file to base64
    const pdfBuffer = fs.readFileSync(pdfPath);
    const pdfBase64 = pdfBuffer.toString("base64");

    // Create HTML with PDF.js to render the PDF
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
          <style>
            body { 
              margin: 0; 
              padding: 20px; 
              background: white;
              font-family: Arial, sans-serif;
            }
            #canvas { 
              border: 1px solid #ccc; 
              box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            }
            #loading {
              text-align: center;
              padding: 50px;
              font-size: 18px;
            }
          </style>
        </head>
        <body>
          <div id="loading">Loading PDF page ${page}...</div>
          <canvas id="canvas" style="display: none;"></canvas>
          <script>
            pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
            
            async function renderPDF() {
              try {
                const pdfData = atob('${pdfBase64}');
                const pdf = await pdfjsLib.getDocument({data: pdfData}).promise;
                const page = await pdf.getPage(${page});
                window.totalPages = pdf.numPages;
                
                const canvas = document.getElementById('canvas');
                const context = canvas.getContext('2d');
                
                const viewport = page.getViewport({scale: 2});
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                
                await page.render({
                  canvasContext: context,
                  viewport: viewport
                }).promise;
                
                document.getElementById('loading').style.display = 'none';
                canvas.style.display = 'block';
                
                // Signal that rendering is complete
                window.renderComplete = true;
              } catch (error) {
                document.getElementById('loading').textContent = 'Error loading PDF: ' + error.message;
                console.error('PDF rendering error:', error);
              }
            }
            
            renderPDF();
          </script>
        </body>
      </html>
    `;

    await browserPage.setContent(html, { waitUntil: "networkidle0" });
    const totalPages = await browserPage.evaluate(
      () => (window as any).totalPages
    );

    console.log(`Total pages in PDF: ${totalPages}`);

    // Wait for PDF rendering to complete
    await browserPage.waitForFunction(
      () => (window as any).renderComplete === true,
      {
        timeout: 10000,
      }
    );

    // Take screenshot of the canvas
    const canvas = await browserPage.$("#canvas");
    if (!canvas) {
      throw new Error("Canvas element not found");
    }

    const screenshot = await canvas.screenshot({
      type: "png",
    });

    await browser.close();

    return new Response(Buffer.from(screenshot), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=3600",
        "total-pages": totalPages.toString(),
        "current-page": page.toString(),
      },
    });
  } catch (error) {
    console.error("Error converting PDF to image:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    return new Response(`Error: ${errorMessage}`, { status: 500 });
  }
};
