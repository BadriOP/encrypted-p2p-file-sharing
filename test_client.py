import asyncio
import os
import base64
import websockets

# Windows socket permission/event-loop fix
asyncio.set_event_loop_policy(
    asyncio.WindowsSelectorEventLoopPolicy()
)

from backend.encryption import encrypt_data, decrypt_data
from backend.integrity import calculate_file_hash
from backend.key_exchange import (
    generate_key_pair,
    serialize_public_key,
    load_public_key,
    derive_shared_key
)

CHUNK_SIZE = 64 * 1024


async def receive_messages(websocket, shared_key):
    filename = None
    encrypted_data = bytearray()

    while True:
        message = await websocket.recv()

        # Ignore public key messages
        if message.startswith("PUBLIC_KEY:"):
            continue

        # File start
        elif message.startswith("FILE_START:"):
            parts = message.split(":", 2)

            filename = parts[1]
            original_hash = parts[2]

            encrypted_data = bytearray()

            print(f"\nReceiving encrypted file: {filename}")
    

        # File chunk
        elif message.startswith("FILE_CHUNK:"):
            data = message.split(":", 1)[1]

            encrypted_data.extend(
                base64.b64decode(data)
            )

        # File end
        elif message.startswith("FILE_END:"):
            nonce = base64.b64decode(
                message.split(":", 1)[1]
            )

            try:
                decrypted_data = decrypt_data(
                    nonce,
                    bytes(encrypted_data),
                    shared_key
                )

                # Calculate received file hash
                received_hash = calculate_file_hash(
                    decrypted_data
                )

                if received_hash == original_hash:
                
                    output_file = f"received_{filename}"

                    with open(output_file, "wb") as file:
                        file.write(decrypted_data)

                    print(
                        f"File decrypted and received: {output_file}"
                    )

                    print("File integrity verified!")
                    print("SHA-256 hash matched.")

                else:
                
                    print("File integrity check failed!")
                    print("SHA-256 hash does not match.")

            except Exception as e:
                print(f"File decryption failed: {e}")

            filename = None
            encrypted_data = bytearray()

        # Normal message
        else:
            print(f"\nReceived: {message}")


async def send_messages(websocket, shared_key):

    while True:

        message = await asyncio.to_thread(
            input,
            "Enter message: "
        )

        if message.lower() == "exit":
            break

        # Send file
        if message.startswith("/send "):

            filepath = message[6:].strip()

            if not os.path.isfile(filepath):
                print("File not found!")
                continue

            filename = os.path.basename(filepath)

            # Read file
            with open(filepath, "rb") as file:
                original_data = file.read()

            # Calculate file hash
            file_hash = calculate_file_hash(original_data)


            # Encrypt file
            nonce, encrypted_data = encrypt_data(
                original_data,
                shared_key
            )

            # Send filename
            await websocket.send(
                f"FILE_START:{filename}:{file_hash}"
            )

            # Send encrypted chunks
            for i in range(
                0,
                len(encrypted_data),
                CHUNK_SIZE
            ):

                chunk = encrypted_data[
                    i:i + CHUNK_SIZE
                ]

                encoded_chunk = base64.b64encode(
                    chunk
                ).decode("ascii")

                await websocket.send(
                    f"FILE_CHUNK:{encoded_chunk}"
                )

            # Send nonce
            encoded_nonce = base64.b64encode(
                nonce
            ).decode("ascii")

            await websocket.send(
                f"FILE_END:{encoded_nonce}"
            )

            print(
                f"Encrypted and sent: {filename}"
            )

        # Send normal message
        else:
            await websocket.send(message)


async def test():

    uri = "ws://127.0.0.1:8000/ws"

    # Generate X25519 key pair
    private_key, public_key = generate_key_pair()

    public_key_bytes = serialize_public_key(
        public_key
    )

    async with websockets.connect(
        uri,
        max_size=None
    ) as websocket:

        # Receive server connection message
        server_message = await websocket.recv()

        print(server_message)

        # Send our public key
        encoded_public_key = base64.b64encode(
            public_key_bytes
        ).decode("ascii")

        await websocket.send(
            f"PUBLIC_KEY:{encoded_public_key}"
        )

        print("Public key sent.")

        # Wait for peer public key
        while True:

            peer_message = await websocket.recv()

            if peer_message.startswith(
                "PUBLIC_KEY:"
            ):
                peer_key_bytes = base64.b64decode(
                    peer_message.split(":", 1)[1]
                )

                peer_public_key = load_public_key(
                    peer_key_bytes
                )

                # Generate shared AES key
                shared_key = derive_shared_key(
                    private_key,
                    peer_public_key
                )

                print(
                    "Secure connection established!"
                )

                print(
                    "Shared key generated successfully."
                )

                print(
                    "Shared key:", shared_key.hex()
                )

                break

        # Start sending and receiving
        await asyncio.gather(
            send_messages(
                websocket,
                shared_key
            ),
            receive_messages(
                websocket,
                shared_key
            )
        )


asyncio.run(test())