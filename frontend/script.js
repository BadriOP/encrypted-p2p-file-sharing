const socket =
    new WebSocket("ws://127.0.0.1:8000/ws");

const webrtcSocket =
    new WebSocket("ws://127.0.0.1:8000/webrtc");

let peerConnection = null;
let dataChannel = null;

let ecdhKeyPair = null;
let sharedAESKey = null;
let remoteCryptoPublicKey = null;


async function generateCryptoKeyPair() {

    ecdhKeyPair = await crypto.subtle.generateKey(
        {
            name: "ECDH",
            namedCurve: "P-256"
        },
        true,
        [
            "deriveKey",
            "deriveBits"
        ]
    );

    console.log("ECDH key pair generated!");
}

async function exportCryptoPublicKey() {

    const publicKey =
        await crypto.subtle.exportKey(
            "jwk",
            ecdhKeyPair.publicKey
        );

    return publicKey;
}

async function importPeerPublicKey(publicKeyJWK) {

    remoteCryptoPublicKey =
        await crypto.subtle.importKey(
            "jwk",
            publicKeyJWK,
            {
                name: "ECDH",
                namedCurve: "P-256"
            },
            true,
            []
        );

    console.log("Peer crypto public key received!");

    // Derive AES-256-GCM key

    sharedAESKey =
        await crypto.subtle.deriveKey(
            {
                name: "ECDH",
                public: remoteCryptoPublicKey
            },
            ecdhKeyPair.privateKey,
            {
                name: "AES-GCM",
                length: 256
            },
            false,
            [
                "encrypt",
                "decrypt"
            ]
        );

    console.log(
        "Shared AES-256-GCM key derived!"
    );
}

generateCryptoKeyPair();

socket.onopen = () => {

    console.log("Connected to server");

};


socket.onmessage = (event) => {

    console.log(
        "Server message:",
        event.data
    );

};

webrtcSocket.onopen = async () => {

    console.log(
        "WebRTC signaling connected!"
    );

    // Wait for ECDH key generation

    while (!ecdhKeyPair) {

        await new Promise(
            resolve => setTimeout(resolve, 50)
        );

    }

    const publicKey =
        await exportCryptoPublicKey();

    webrtcSocket.send(
        "CRYPTO_PUBLIC_KEY:" +
        JSON.stringify(publicKey)
    );

    console.log(
        "Crypto public key sent!"
    );
};


const configuration = {

    iceServers: [
        {
            urls: "stun:stun.l.google.com:19302"
        }
    ]

};


function createPeerConnection() {

    peerConnection =
        new RTCPeerConnection(
            configuration
        );


    peerConnection.onicecandidate =
        (event) => {

            if (event.candidate) {

                webrtcSocket.send(
                    JSON.stringify({
                        type: "candidate",
                        candidate: event.candidate
                    })
                );

            }

        };


    peerConnection.ondatachannel =
        (event) => {

            console.log(
                "DataChannel received!"
            );

            dataChannel =
                event.channel;

            setupDataChannel();

        };

}

function setupDataChannel() {

    dataChannel.binaryType =
        "arraybuffer";


    dataChannel.onopen = () => {

        console.log(
            "WebRTC DataChannel connected!"
        );

        document.getElementById(
            "connectionStatus"
        ).innerText =
            "WebRTC Connected";

    };


    dataChannel.onmessage =
        async (event) => {

            await handleP2PMessage(
                event
            );

        };


    dataChannel.onerror =
        (error) => {

            console.error(
                "DataChannel error:",
                error
            );

        };

}

function sendMessage() {

    const input =
        document.getElementById(
            "messageInput"
        );

    const message =
        input.value.trim();


    if (!message) {
        return;
    }


    if (
        !dataChannel ||
        dataChannel.readyState !== "open"
    ) {

        alert(
            "WebRTC connection is not ready."
        );

        return;

    }


    dataChannel.send(
        JSON.stringify({
            type: "message",
            message: message
        })
    );


    console.log(
        "P2P message sent:",
        message
    );


    const messages =
        document.getElementById(
            "messages"
        );

    messages.innerHTML +=
        `<p>You: ${message}</p>`;


    input.value = "";

}


let receivingFile = false;

let receivedChunks = [];

let receivedFileName = "";

let receivedFileSize = 0;

let receivedBytes = 0;

let receivedNonce = null;

let receivedHash = "";


async function handleP2PMessage(event) {

    if (
        typeof event.data === "string"
    ) {

        let message;

        try {

            message =
                JSON.parse(event.data);

        } catch {

            console.log(
                "Peer:",
                event.data
            );

            return;

        }


        // Normal message

        if (
            message.type === "message"
        ) {

            const messages =
                document.getElementById(
                    "messages"
                );

            messages.innerHTML +=
                `<p>Peer: ${message.message}</p>`;

        }

        else if (
            message.type === "encrypted-file-start"
        ) {

            receivingFile = true;

            receivedChunks = [];

            receivedFileName =
                message.name;

            receivedFileSize =
                message.originalSize;

            receivedBytes = 0;

            receivedNonce =
                base64ToUint8Array(
                    message.nonce
                );

            receivedHash =
                message.hash;


            console.log(
                "Receiving encrypted file:",
                receivedFileName
            );


            document.getElementById(
                "fileStatus"
            ).innerText =
                `Receiving encrypted ${receivedFileName}...`;

        }


        else if (
            message.type === "encrypted-file-end"
        ) {

            receivingFile = false;

            console.log(
                "Encrypted file received."
            );


            const encryptedData =
                combineChunks(
                    receivedChunks
                );


            try {

                // Decrypt

                const decryptedData =
                    await crypto.subtle.decrypt(
                        {
                            name: "AES-GCM",
                            iv: receivedNonce
                        },
                        sharedAESKey,
                        encryptedData
                    );


                console.log(
                    "File decrypted successfully!"
                );


                // SHA-256

                const hashBuffer =
                    await crypto.subtle.digest(
                        "SHA-256",
                        decryptedData
                    );


                const calculatedHash =
                    bufferToHex(hashBuffer);


                console.log(
                    "Received SHA-256:",
                    calculatedHash
                );


                console.log(
                    "Original SHA-256:",
                    receivedHash
                );


                if (
                    calculatedHash !==
                    receivedHash
                ) {

                    console.error(
                        "SHA-256 hash mismatch!"
                    );

                    document.getElementById(
                        "fileStatus"
                    ).innerText =
                        "Integrity verification failed!";

                    return;

                }


                console.log(
                    "SHA-256 hash matched!"
                );


                // Create file

                const blob =
                    new Blob(
                        [decryptedData]
                    );


                const url =
                    URL.createObjectURL(
                        blob
                    );


                const link =
                    document.createElement(
                        "a"
                    );


                link.href = url;

                link.download =
                    "received_" +
                    receivedFileName;


                link.click();


                URL.revokeObjectURL(
                    url
                );


                console.log(
                    "File received and verified successfully!"
                );


                document.getElementById(
                    "fileStatus"
                ).innerText =
                    `File received & verified: ${receivedFileName}`;


            } catch (error) {

                console.error(
                    "File decryption failed:",
                    error
                );


                document.getElementById(
                    "fileStatus"
                ).innerText =
                    "File decryption failed!";

            }


            receivedChunks = [];

        }


        return;
    }

    if (
        event.data instanceof ArrayBuffer
    ) {

        if (!receivingFile) {
            return;
        }


        receivedChunks.push(
            event.data
        );


        receivedBytes +=
            event.data.byteLength;


        console.log(
            `Received encrypted: ${receivedBytes} bytes`
        );

    }

}

async function sendFile() {

    const fileInput =
        document.getElementById(
            "fileInput"
        );


    const file =
        fileInput.files[0];


    if (!file) {

        alert(
            "Please select a file first."
        );

        return;

    }


    if (
        !dataChannel ||
        dataChannel.readyState !== "open"
    ) {

        alert(
            "WebRTC connection is not ready."
        );

        return;

    }


    if (!sharedAESKey) {

        alert(
            "Secure encryption key is not ready yet."
        );

        return;

    }


    console.log(
        "Preparing encrypted file:",
        file.name
    );


    const fileStatus =
        document.getElementById(
            "fileStatus"
        );


    fileStatus.innerText =
        `Encrypting ${file.name}...`;

    const fileData =
        await file.arrayBuffer();

    const hashBuffer =
        await crypto.subtle.digest(
            "SHA-256",
            fileData
        );


    const fileHash =
        bufferToHex(hashBuffer);


    console.log(
        "Original SHA-256:",
        fileHash
    );


    const nonce =
        crypto.getRandomValues(
            new Uint8Array(12)
        );

    fileStatus.innerText =
        `Encrypting ${file.name}...`;


    const encryptedData =
        await crypto.subtle.encrypt(
            {
                name: "AES-GCM",
                iv: nonce
            },
            sharedAESKey,
            fileData
        );


    console.log(
        "File encrypted successfully!"
    );


    console.log(
        "Encrypted size:",
        encryptedData.byteLength
    );

    dataChannel.send(
        JSON.stringify({
            type: "encrypted-file-start",

            name: file.name,

            originalSize: file.size,

            encryptedSize:
                encryptedData.byteLength,

            nonce:
                uint8ArrayToBase64(
                    nonce
                ),

            hash: fileHash
        })
    );


    const CHUNK_SIZE =
        16 * 1024;


    let offset = 0;


    while (
        offset <
        encryptedData.byteLength
    ) {

        const chunk =
            encryptedData.slice(
                offset,
                offset + CHUNK_SIZE
            );


        dataChannel.send(
            chunk
        );


        offset +=
            chunk.byteLength;


        console.log(
            `Encrypted sent: ${offset} / ${encryptedData.byteLength} bytes`
        );


        fileStatus.innerText =
            `Sending encrypted: ${offset} / ${encryptedData.byteLength} bytes`;


        // Prevent DataChannel overload

        await new Promise(
            resolve =>
                setTimeout(
                    resolve,
                    5
                )
        );

    }


    dataChannel.send(
        JSON.stringify({
            type: "encrypted-file-end"
        })
    );


    console.log(
        "Encrypted file sent successfully!"
    );


    fileStatus.innerText =
        "Encrypted file sent successfully!";

}

webrtcSocket.onmessage =
    async (event) => {

        // Crypto public key

        if (
            event.data.startsWith(
                "CRYPTO_PUBLIC_KEY:"
            )
        ) {

            const publicKeyJSON =
                JSON.parse(
                    event.data.substring(
                        "CRYPTO_PUBLIC_KEY:"
                            .length
                    )
                );


            await importPeerPublicKey(
                publicKeyJSON
            );


            return;

        }


        // WebRTC signaling

        const message =
            JSON.parse(
                event.data
            );


        if (!peerConnection) {

            createPeerConnection();

        }

        if (
            message.type === "offer"
        ) {

            console.log(
                "Offer received!"
            );


            await peerConnection
                .setRemoteDescription(
                    new RTCSessionDescription(
                        message.offer
                    )
                );


            const answer =
                await peerConnection
                    .createAnswer();


            await peerConnection
                .setLocalDescription(
                    answer
                );


            webrtcSocket.send(
                JSON.stringify({
                    type: "answer",
                    answer: answer
                })
            );


            console.log(
                "Answer sent!"
            );

        }


        else if (
            message.type === "answer"
        ) {

            console.log(
                "Answer received!"
            );


            await peerConnection
                .setRemoteDescription(
                    new RTCSessionDescription(
                        message.answer
                    )
                );

        }


        else if (
            message.type === "candidate"
        ) {

            try {

                await peerConnection
                    .addIceCandidate(
                        new RTCIceCandidate(
                            message.candidate
                        )
                    );

            } catch (error) {

                console.error(
                    "ICE candidate error:",
                    error
                );

            }

        }

    };


// ==========================================
// Start WebRTC
// ==========================================

async function startWebRTC() {

    if (!peerConnection) {

        createPeerConnection();

    }


    dataChannel =
        peerConnection.createDataChannel(
            "fileTransfer"
        );


    setupDataChannel();


    const offer =
        await peerConnection.createOffer();


    await peerConnection
        .setLocalDescription(
            offer
        );


    webrtcSocket.send(
        JSON.stringify({
            type: "offer",
            offer: offer
        })
    );


    console.log(
        "WebRTC offer sent!"
    );

}


// ==========================================
// Utility Functions
// ==========================================

function uint8ArrayToBase64(
    bytes
) {

    let binary = "";

    for (
        let i = 0;
        i < bytes.length;
        i++
    ) {

        binary += String.fromCharCode(
            bytes[i]
        );

    }

    return btoa(binary);

}


function base64ToUint8Array(
    base64
) {

    const binary =
        atob(base64);

    const bytes =
        new Uint8Array(
            binary.length
        );


    for (
        let i = 0;
        i < binary.length;
        i++
    ) {

        bytes[i] =
            binary.charCodeAt(i);

    }


    return bytes;

}


function combineChunks(
    chunks
) {

    let totalLength = 0;


    for (
        const chunk of chunks
    ) {

        totalLength +=
            chunk.byteLength;

    }


    const combined =
        new Uint8Array(
            totalLength
        );


    let offset = 0;


    for (
        const chunk of chunks
    ) {

        combined.set(
            new Uint8Array(chunk),
            offset
        );


        offset +=
            chunk.byteLength;

    }


    return combined.buffer;

}


function bufferToHex(
    buffer
) {

    const bytes =
        new Uint8Array(
            buffer
        );


    return Array.from(bytes)
        .map(
            byte =>
                byte
                    .toString(16)
                    .padStart(2, "0")
        )
        .join("");

}