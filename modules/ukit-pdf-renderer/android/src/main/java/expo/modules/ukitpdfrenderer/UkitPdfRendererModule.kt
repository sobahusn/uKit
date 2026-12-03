package expo.modules.ukitpdfrenderer

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

class UkitPdfRendererModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("UkitPdfRenderer")

    AsyncFunction("renderPageAsync") { fileUri: String, pageIndex: Int, targetWidth: Int ->
      val context = appContext.reactContext
        ?: throw CodedException("ERR_NO_CONTEXT", "React context is unavailable.", null)

      val cleanPath = resolveLocalPath(fileUri)
      val sourceFile = File(cleanPath)
      if (!sourceFile.exists() || !sourceFile.canRead()) {
        throw CodedException(
          "ERR_FILE_NOT_FOUND",
          "PDF file does not exist or is not readable at path: $cleanPath",
          null
        )
      }

      val safeWidth = max(64, targetWidth)
      val thumbsDir = File(context.cacheDir, "ukit_thumbs")
      if (!thumbsDir.exists()) {
        thumbsDir.mkdirs()
      }

      val pathHash = cleanPath.hashCode().toUInt().toString(16)
      val outFile = File(thumbsDir, "pdf_${pathHash}_p${pageIndex}_w${safeWidth}.jpg")
      if (outFile.exists() && outFile.length() > 0L) {
        // Reuse already-rendered cache file if dimensions can be read from bitmap bounds
        val opts = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
        android.graphics.BitmapFactory.decodeFile(outFile.absolutePath, opts)
        if (opts.outWidth > 0 && opts.outHeight > 0) {
          return@AsyncFunction mapOf(
            "uri" to "file://${outFile.absolutePath}",
            "width" to opts.outWidth,
            "height" to opts.outHeight
          )
        }
      }

      var pfd: ParcelFileDescriptor? = null
      var renderer: PdfRenderer? = null
      var page: PdfRenderer.Page? = null
      var bitmap: Bitmap? = null

      try {
        pfd = ParcelFileDescriptor.open(sourceFile, ParcelFileDescriptor.MODE_READ_ONLY)
        renderer = PdfRenderer(pfd)

        if (pageIndex < 0 || pageIndex >= renderer.pageCount) {
          throw CodedException(
            "ERR_INVALID_PAGE",
            "Page index $pageIndex out of bounds (total pages: ${renderer.pageCount}).",
            null
          )
        }

        page = renderer.openPage(pageIndex)
        val pageW = max(1, page.width)
        val pageH = max(1, page.height)
        val targetHeight = max(1, ((pageH.toFloat() / pageW.toFloat()) * safeWidth).roundToInt())

        bitmap = Bitmap.createBitmap(safeWidth, targetHeight, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawColor(Color.WHITE)

        page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)

        FileOutputStream(outFile).use { fos ->
          val ok = bitmap.compress(Bitmap.CompressFormat.JPEG, 80, fos)
          if (!ok) {
            throw CodedException(
              "ERR_COMPRESS_FAILED",
              "Failed to compress rendered PDF page $pageIndex to JPEG.",
              null
            )
          }
          fos.flush()
        }

        mapOf(
          "uri" to "file://${outFile.absolutePath}",
          "width" to safeWidth,
          "height" to targetHeight
        )
      } catch (e: CodedException) {
        throw e
      } catch (e: SecurityException) {
        throw CodedException(
          "ERR_PASSWORD_PROTECTED",
          "PDF cannot be rendered (password protected or restricted): ${e.message}",
          e
        )
      } catch (e: Throwable) {
        throw CodedException(
          "ERR_RENDER_FAILED",
          "Failed to render PDF page $pageIndex: ${e.message ?: e.javaClass.simpleName}",
          e
        )
      } finally {
        try {
          page?.close()
        } catch (_: Throwable) {}
        try {
          renderer?.close()
        } catch (_: Throwable) {}
        try {
          pfd?.close()
        } catch (_: Throwable) {}
        try {
          bitmap?.recycle()
        } catch (_: Throwable) {}
      }
    }
  }

  private fun resolveLocalPath(rawUri: String): String {
    val trimmed = rawUri.trim()
    if (trimmed.startsWith("file://")) {
      return Uri.parse(trimmed).path ?: trimmed.removePrefix("file://")
    }
    return trimmed
  }
}
