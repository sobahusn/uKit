import { Link } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

export default function WorkspaceScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>uKit</Text>
      <Text style={styles.subtitle}>
        Offline on-device file utility workspace
      </Text>
      <Link href="/history" style={styles.link}>
        View History &amp; Cache
      </Link>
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
    fontSize: 28,
    fontWeight: "700",
  },
  subtitle: {
    color: "#b7b3ab",
    fontSize: 15,
    textAlign: "center",
  },
  link: {
    color: "#e6b86a",
    fontSize: 15,
    fontWeight: "600",
    marginTop: 8,
  },
});
