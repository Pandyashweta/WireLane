# Wireline // Secure Peer-to-Peer File Transfer System

Wireline is a secure, browser-to-browser direct file sharing application that allows users to transmit files of any size directly between devices using WebRTC technology.

## How it Works

- **Direct WebRTC Data Channels**: Files stream directly from your browser to the recipient's browser. No data is stored on a server or uploaded to the cloud.
- **End-to-End Encryption**: All file fragments are encrypted client-side using industry-standard AES-256-GCM.
- **Secure Signaling**: The signaling node only coordinates the connection handshake. Once established, all data flows purely peer-to-peer.
- **Privacy First**: No registration or tracking cookies are used.

## Getting Started

### Prerequisites

Ensure you have [Node.js](https://nodejs.org) installed on your system.

### Running Locally

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Start the signaling server and frontend**:
   ```bash
   npm run dev
   ```

3. **Open the App**:
   Visit `http://localhost:3000` in your web browser.