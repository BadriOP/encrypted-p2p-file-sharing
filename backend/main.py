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

    # Send already stored public keys
    for peer, public_key in peer_public_keys.items():

        if peer != websocket:
            await websocket.send_text(public_key)

    try:

        while True:

            message = await websocket.receive_text()

            if message.startswith("PUBLIC_KEY:"):

                peer_public_keys[websocket] = message

                for peer in connected_peers:

                    if peer != websocket:
                        await peer.send_text(message)

            else:

                for peer in connected_peers:

                    if peer != websocket:
                        await peer.send_text(message)

    except WebSocketDisconnect:

        if websocket in connected_peers:
            connected_peers.remove(websocket)

        if websocket in peer_public_keys:
            del peer_public_keys[websocket]

webrtc_peers = []
webrtc_public_keys = {}


@app.websocket("/webrtc")
async def webrtc_signaling(websocket: WebSocket):

    await websocket.accept()

    webrtc_peers.append(websocket)

    # Send already known WebRTC crypto public keys
    for peer, public_key in webrtc_public_keys.items():

        if peer != websocket:
            await websocket.send_text(public_key)

    try:

        while True:

            message = await websocket.receive_text()

            # Store browser crypto public key
            if message.startswith("CRYPTO_PUBLIC_KEY:"):

                webrtc_public_keys[websocket] = message

            # Forward signaling message
            for peer in webrtc_peers:

                if peer != websocket:
                    await peer.send_text(message)

    except WebSocketDisconnect:

        if websocket in webrtc_peers:
            webrtc_peers.remove(websocket)

        if websocket in webrtc_public_keys:
            del webrtc_public_keys[websocket]

app.mount(
    "/frontend",
    StaticFiles(directory="frontend"),
    name="frontend"
)


@app.get("/")
async def home():

    return FileResponse("frontend/index.html")