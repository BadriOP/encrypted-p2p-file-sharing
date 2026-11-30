from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

app = FastAPI(title="Encrypted P2P File Sharing")

app.mount(
    "/frontend",
    StaticFiles(directory="frontend"),
    name="frontend"
)

connected_peers = []

# Store public keys of connected peers
peer_public_keys = {}


@app.get("/")
def home():
     return FileResponse("frontend/index.html")


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):

    await websocket.accept()

    connected_peers.append(websocket)

    await websocket.send_text(
        "Connected to P2P server"
    )

    # Send already connected peers' public keys
    for peer, public_key in peer_public_keys.items():

        if peer != websocket:

            await websocket.send_text(
                public_key
            )

    try:

        while True:

            message = await websocket.receive_text()

            # Public key message
            if message.startswith("PUBLIC_KEY:"):

                # Save this peer's public key
                peer_public_keys[websocket] = message

                # Send public key to all other peers
                for peer in connected_peers:

                    if peer != websocket:

                        await peer.send_text(
                            message
                        )

            # Normal message / file data
            else:

                for peer in connected_peers:

                    if peer != websocket:

                        await peer.send_text(
                            message
                        )

    except WebSocketDisconnect:

        if websocket in connected_peers:

            connected_peers.remove(websocket)

        if websocket in peer_public_keys:

            del peer_public_keys[websocket]