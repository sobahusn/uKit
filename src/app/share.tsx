import { Redirect, useLocalSearchParams } from "expo-router";
import React from "react";
import {
  parseExternalShareUrl,
  publishUShareHandoff,
} from "../core/UShareHandoff";

/**
 * Handles external OS Share Sheet intents and `ukit://share?...` deep links,
 * queueing shared files or text into uShare and forwarding to the uShare tab.
 */
export default function ExternalShareRoute() {
  const params = useLocalSearchParams<{
    uri?: string;
    uris?: string | string[];
    text?: string;
    mimeType?: string;
  }>();

  const query = new URLSearchParams();
  if (typeof params.uri === "string" && params.uri.length > 0) {
    query.set("uri", params.uri);
  }
  if (typeof params.uris === "string" && params.uris.length > 0) {
    query.set("uris", params.uris);
  } else if (Array.isArray(params.uris)) {
    for (const item of params.uris) {
      if (item.length > 0) {
        query.append("uris", item);
      }
    }
  }
  if (typeof params.text === "string" && params.text.length > 0) {
    query.set("text", params.text);
  }
  if (typeof params.mimeType === "string" && params.mimeType.length > 0) {
    query.set("mimeType", params.mimeType);
  }

  const syntheticUrl = `ukit://share?${query.toString()}`;
  const parsed = parseExternalShareUrl(syntheticUrl);
  if (parsed !== null) {
    publishUShareHandoff(parsed);
  }

  return <Redirect href="/(tabs)/ushare" />;
}
