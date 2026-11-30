from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse


app = FastAPI()

connected_peers = []
peer_public_keys = {}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):

    await websocket.accept()

    connected_peers.append(websocket)

    await websocket.send_text("Connected to P2P server")

    # Send already stored public keys to newly connected peer
    for peer, public_key in peer_public_keys.items():

        if peer != websocket:
            await websocket.send_text(public_key)

    try:

        while True:

            message = await websocket.receive_text()

            # Public key exchange
            if message.startswith("PUBLIC_KEY:"):

                peer_public_keys[websocket] = message

                # Send public key to other peers
                for peer in connected_peers:

                    if peer != websocket:
                        await peer.send_text(message)

            else:

                # Normal message / file transfer
                for peer in connected_peers:

                    if peer != websocket:
                        await peer.send_text(message)

    except WebSocketDisconnect:

        if websocket in connected_peers:
            connected_peers.remove(websocket)

        if websocket in peer_public_keys:
            del peer_public_keys[websocket]


webrtc_peers = []


@app.websocket("/webrtc")
async def webrtc_signaling(websocket: WebSocket):

    await websocket.accept()

    webrtc_peers.append(websocket)

    try:

        while True:

            message = await websocket.receive_text()

            # Forward WebRTC signaling message
            # to the other browser peer
            for peer in webrtc_peers:

                if peer != websocket:
                    await peer.send_text(message)

    except WebSocketDisconnect:

        if websocket in webrtc_peers:
            webrtc_peers.remove(websocket)


app.mount(
    "/frontend",
    StaticFiles(directory="frontend"),
    name="frontend"
)


@app.get("/")
async def home():

    return FileResponse("frontend/index.html")