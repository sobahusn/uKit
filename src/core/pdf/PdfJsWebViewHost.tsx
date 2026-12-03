import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import {
  PDFJS_WEBVIEW_HTML,
  handlePdfWebViewMessage,
  markPdfWebViewLoaded,
  registerPdfWebViewRef,
} from "./pdfJsBridge";

export function PdfJsWebViewHost() {
  return (
    <View pointerEvents="none" style={styles.hiddenContainer}>
      <WebView
        ref={registerPdfWebViewRef}
        originWhitelist={["*"]}
        source={{ html: PDFJS_WEBVIEW_HTML }}
        javaScriptEnabled
        domStorageEnabled
        onLoadEnd={markPdfWebViewLoaded}
        onMessage={(event) => {
          handlePdfWebViewMessage(event.nativeEvent.data);
        }}
        style={styles.hiddenWebView}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hiddenContainer: {
    position: "absolute",
    width: 1,
    height: 1,
    opacity: 0,
    overflow: "hidden",
    left: -10,
    top: -10,
  },
  hiddenWebView: {
    width: 1,
    height: 1,
  },
});
