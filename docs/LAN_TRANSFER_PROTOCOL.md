# uShare LAN P2P File Transfer Protocol Specification (v1.0)

Offline, zero-backend, LocalSend-inspired local-area network file transfer protocol for **uKit Mobile**.  
Designed to stream multi-gigabyte files (`> 5 GB`) over local Wi-Fi/LAN without buffering payloads in JavaScript memory (`64 KB` streaming chunks), with resilient AP-isolation fallback, strict disk safety margins, and cross-OS path sanitization.

---

## 1. Architecture & Discovery Sequence

1. **UDP Multicast Discovery (`224.0.0.167:53317`)**:
   - On startup, **DiscoveryLayer** inspects the active network interface using `expo-network`.
   - Virtual adapters, VPN tunnels (`NetworkStateType.VPN`, CGNAT `100.64.0.0/10`), cellular interfaces, loopback (`127.0.0.0/8`), and link-local addresses (`169.254.0.0/16`) are filtered out so only active local Wi-Fi / Ethernet IPv4 subnets are bound.
   - Devices broadcast signed metadata frames (`PeerAnnouncement`) to `224.0.0.167:53317` and listen for peer announcements or direct unicast responses.
2. **Manual IP Fallback (AP Isolation Bypass)**:
   - When enterprise/public Wi-Fi enforces router AP Isolation or blocks IGMP multicast packets (`MulticastBlockedError` or discovery timeout), users enter a peer IPv4 address (or scan a QR endpoint).
   - **DiscoveryLayer** performs a direct HTTP/HTTPS unicast probe via `GET /api/ushare/v1/info`.
3. **Handshake & Storage Guardrail (`prepare-upload`)**:
   - Sender submits peer info, optional PIN, and the complete manifest of file names, byte sizes, MIME types, and optional SHA-256 digests.
   - Receiver verifies PIN (if configured), checks free internal storage (`freeDiskBytes >= totalBytes * 1.1`), sanitizes all filenames across OS rules (`< 255` UTF-8 bytes), and holds the session in `Request` state until user approval (`Accepted` or `Declined`).
4. **64 KB Chunked Streaming (`upload`) & Cleanup**:
   - Sender streams each file using `64 KB` (`65,536 B`) chunks to `POST /api/ushare/v1/upload` with `sessionId`, `fileId`, and single-use upload `token`.
   - Receiver increments its streaming parser in `64 KB` slices directly into an open `expo-file-system` `FileHandle` (`*.part` temp file) — keeping RAM usage constant (`O(1)`).
   - Upon completion of all files, `.part` files are committed to their final URIs and the session transitions to `Finished`.
   - On network drop, explicit `POST /api/ushare/v1/cancel`, or server error, open file descriptors are immediately closed and all `.part` files are deleted (`Canceled`).

### End-to-End Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    participant Sender as Sender Device (uShare Client)
    participant LAN as Local Wi-Fi / UDP 224.0.0.167:53317
    participant Receiver as Receiver Device (uShare Server)
    participant Disk as Device Storage (.part -> Final)

    Note over Sender,Receiver: 1. Peer Discovery (UDP Multicast or Unicast Fallback)
    Sender->>LAN: Multicast Announcement / Probe (224.0.0.167:53317)
    alt Multicast Allowed
        LAN-->>Receiver: Deliver UDP Datagram
        Receiver-->>Sender: Unicast/Multicast PeerAnnouncement
    else AP Isolation / Multicast Blocked
        Sender->>Receiver: Unicast Fallback GET /api/ushare/v1/info
        Receiver-->>Sender: 200 OK (Device Info + TLS Fingerprint)
    end

    Note over Sender,Receiver: 2. Handshake, Fingerprint & Disk Space Check
    Sender->>Receiver: POST /api/ushare/v1/prepare-upload (Manifest + PIN?)
    Receiver->>Disk: Check freeBytes >= totalBytes * 1.1
    alt Insufficient Storage
        Receiver-->>Sender: 507 Insufficient Storage (InsufficientStorageError)
    else Invalid PIN
        Receiver-->>Sender: 401 Unauthorized (PinInvalidError)
    else Space OK & User Accepts
        Receiver->>Disk: Reserve session temp dir & sanitize filenames
        Receiver-->>Sender: 200 OK { sessionId, files: { fileId: token } }
    end

    Note over Sender,Disk: 3. 64 KB Chunked Upload Stream (O(1) RAM)
    loop For each accepted fileId in 64 KB chunks
        Sender->>Receiver: POST /api/ushare/v1/upload?sessionId&fileId&token (64KB stream)
        Receiver->>Disk: Write raw bytes to <session>/<fileId>.part
    end

    alt Stream Completed
        Receiver->>Disk: Commit .part -> sanitized final filename
        Receiver-->>Sender: 200 OK { status: "Finished", bytesWritten }
    else Socket Drop or User Cancel
        Sender->>Receiver: POST /api/ushare/v1/cancel?sessionId
        Receiver->>Disk: Close FileHandle & unlink all *.part temp files
        Receiver-->>Sender: 200 OK { status: "Canceled", cleanedFiles }
    end
```

---

## 2. Deterministic Session State Machine

```mermaid
stateDiagram-v2
    [*] --> Request: prepare-upload received
    Request --> Accepted: User accepts & disk check passes
    Request --> Declined: User declines / invalid PIN
    Request --> Canceled: Sender aborts / timeout
    Accepted --> Uploading: First 64KB chunk arrives
    Accepted --> Canceled: Cancel / disconnect before upload
    Uploading --> Finished: All files flushed & .part committed
    Uploading --> Canceled: Socket drop / POST /cancel / error
    Declined --> [*]
    Finished --> [*]
    Canceled --> [*]
```

---

## 3. Transport & Port Configuration

| Parameter | Value | Notes |
| --- | --- | --- |
| Multicast Group | `224.0.0.167` | IPv4 local-scope multicast address |
| Default UDP / TCP Port | `53317` | Shared discovery & HTTP/HTTPS REST port |
| Stream Chunk Size | `65536` bytes (`64 KB`) | Fixed streaming frame size for read/write handles |
| Disk Safety Margin | `1.10x` (`totalBytes * 1.1`) | Required free disk space before accepting session |
| Protocol Version | `"1.0"` | Advertised in `info` and `PeerAnnouncement` |

---

## 4. Local REST Endpoints & Strict JSON Schemas

Base URL: `https://<peer-ip>:53317` (or `http://<peer-ip>:53317` over trusted local loopback/sandbox development)

### 4.1 `GET /api/ushare/v1/info`

Returns device identity, OS metadata, active protocol version, ephemeral TLS certificate SHA-256 fingerprint, and whether a transfer PIN is enforced. Used for manual IP fallback probing and initial trust verification.

**Response `200 OK` (`application/json`)**

```json
{
  "alias": "Amber Falcon",
  "version": "1.0",
  "deviceModel": "Pixel 8 Pro",
  "deviceType": "mobile",
  "os": "android",
  "fingerprint": "a3f9c12e88b0417f9e1d2a5c7b4e1092f11a08c4e3d21b9a77e1c4b2a9801d22",
  "port": 53317,
  "protocol": "https",
  "requiresPin": false
}
```

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `alias` | `string` | Yes | Random two-word alias (e.g. `"Amber Falcon"`) |
| `version` | `string` | Yes | Protocol version (`"1.0"`) |
| `deviceModel` | `string` | Yes | Hardware model string from `expo-device` |
| `deviceType` | `"mobile" \| "tablet" \| "desktop" \| "unknown"` | Yes | Device form factor |
| `os` | `"android" \| "ios" \| "macos" \| "windows" \| "linux" \| "web" \| "unknown"` | Yes | Device operating system |
| `fingerprint` | `string` | Yes | 64-char hex SHA-256 certificate/identity digest |
| `port` | `number` | Yes | Active listening TCP port |
| `protocol` | `"https" \| "http"` | Yes | Transport scheme |
| `requiresPin` | `boolean` | Yes | True if `prepare-upload` requires `pin` |

---

### 4.2 `POST /api/ushare/v1/prepare-upload`

Negotiates a multi-file transfer batch, validates the PIN (if required), verifies available storage (`freeDisk >= totalBytes * 1.1`), sanitizes all target filenames across OS constraints, and issues per-file upload tokens.

**Request Body (`application/json`)**

```json
{
  "info": {
    "alias": "Cobalt Fox",
    "version": "1.0",
    "deviceModel": "iPhone 16",
    "deviceType": "mobile",
    "os": "ios",
    "fingerprint": "9f10b3a2e7c4410d...",
    "port": 53317,
    "protocol": "https"
  },
  "pin": "4821",
  "files": {
    "file-01": {
      "id": "file-01",
      "fileName": "CON:quarterly/report?.pdf",
      "size": 10485760,
      "fileType": "application/pdf",
      "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    }
  }
}
```

**Responses:**
- **`200 OK` (Accepted):**
  ```json
  {
    "sessionId": "sess-9a4e1c2f7b18",
    "accepted": true,
    "files": {
      "file-01": "tok-f821c03a9d41e772"
    },
    "expiresAt": 1795944511000
  }
  ```
- **`401 Unauthorized` (`PinInvalidError`):** `{ "error": "PinInvalidError", "message": "Invalid or missing transfer PIN" }`
- **`403 Forbidden` (Declined):** `{ "error": "TransferAbortedError", "message": "Transfer declined by recipient" }`
- **`507 Insufficient Storage` (`InsufficientStorageError`):** `{ "error": "InsufficientStorageError", "requiredBytes": 11534336, "availableBytes": 5242880 }`

---

### 4.3 `POST /api/ushare/v1/upload`

Streams raw binary chunks (`application/octet-stream`) directly to a `.part` temp file on disk in `64 KB` increments without in-memory full-file buffering. Supports both `Content-Length` and HTTP/1.1 `Transfer-Encoding: chunked`.

**Query Parameters:**
- `sessionId` (`string`, required): Session ID returned by `prepare-upload`
- `fileId` (`string`, required): Manifest file key
- `token` (`string`, required): Per-file upload token issued in `prepare-upload`

**Request Headers:**
- `Content-Type: application/octet-stream`
- `Content-Length: <exact file bytes>` or `Transfer-Encoding: chunked`

**Responses:**
- **`200 OK`:**
  ```json
  {
    "sessionId": "sess-9a4e1c2f7b18",
    "fileId": "file-01",
    "bytesWritten": 10485760,
    "sessionStatus": "Finished",
    "savedUri": "file:///.../Documents/ukit-exports/_CON_quarterly_report_.pdf"
  }
  ```
- **`403 Forbidden`:** Invalid session token or mismatched file ID
- **`409 Conflict`:** Session already `Canceled` or `Declined`
- **`413 Payload Too Large`:** Uploaded stream exceeded declared file size in manifest

---

### 4.4 `POST /api/ushare/v1/cancel`

Aborts an active `Request`, `Accepted`, or `Uploading` session, terminates open streaming sockets, closes file handles, and deletes all temporary `.part` files on disk.

**Query Parameters or JSON Body:**
- `sessionId` (`string`, required)
- `reason` (`string`, optional)

**Response `200 OK` (`application/json`):**

```json
{
  "sessionId": "sess-9a4e1c2f7b18",
  "status": "Canceled",
  "cleanedTempFiles": 1
}
```
