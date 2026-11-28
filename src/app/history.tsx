import { StyleSheet, Text, View } from "react-native";

export default function HistoryScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>History &amp; Cache</Text>
      <Text style={styles.subtitle}>
        Local conversion history and cache management
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#252627",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  title: {
    color: "#f2efe9",
    fontSize: 22,
    fontWeight: "700",
  },
  subtitle: {
    color: "#b7b3ab",
    fontSize: 14,
    textAlign: "center",
  },
});
