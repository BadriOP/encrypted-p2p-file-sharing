const socket = new WebSocket("ws://127.0.0.1:8000/ws");
const webrtcSocket = new WebSocket("ws://127.0.0.1:8000/webrtc");

let peerConnection;
let dataChannel;

socket.onopen = () => {
    console.log("Connected to server");
};

socket.onmessage = (event) => {

    console.log("Server message:", event.data);

    const messages = document.getElementById("messages");

    if (messages) {
        messages.innerHTML += `<p>${event.data}</p>`;
    }
};


// ==============================
// Send Normal Message
// ==============================

function sendMessage() {

    const input = document.getElementById("messageInput");

    const message = input.value.trim();

    if (!message) {
        return;
    }

    // Send through WebRTC if connected
    if (dataChannel && dataChannel.readyState === "open") {

        dataChannel.send(
            JSON.stringify({
                type: "message",
                message: message
            })
        );

        console.log("P2P message sent:", message);

        input.value = "";

        return;
    }

    alert("WebRTC connection is not ready.");
}


// ==============================
// WebRTC Configuration
// ==============================

const configuration = {

    iceServers: [
        {
            urls: "stun:stun.l.google.com:19302"
        }
    ]

};


// ==============================
// Create Peer Connection
// ==============================

function createPeerConnection() {

    peerConnection = new RTCPeerConnection(configuration);


    peerConnection.onicecandidate = (event) => {

        if (event.candidate) {

            webrtcSocket.send(
                JSON.stringify({
                    type: "candidate",
                    candidate: event.candidate
                })
            );

        }

    };


    peerConnection.ondatachannel = (event) => {

        console.log("DataChannel received!");

        dataChannel = event.channel;

        setupDataChannel();

    };

}


// ==============================
// Setup DataChannel
// ==============================

function setupDataChannel() {

    dataChannel.binaryType = "arraybuffer";


    dataChannel.onopen = () => {

        console.log("WebRTC DataChannel connected!");

        const status =
            document.getElementById("connectionStatus");

        if (status) {

            status.innerText =
                "WebRTC Connected";

        }

    };


    dataChannel.onmessage = async (event) => {

        await handleP2PMessage(event);

    };


    dataChannel.onerror = (error) => {

        console.error(
            "DataChannel error:",
            error
        );

    };

}


// ==============================
// File Receiving Variables
// ==============================

let receivingFile = false;
let receivedChunks = [];
let receivedFileName = "";
let receivedFileSize = 0;
let receivedBytes = 0;


// ==============================
// Handle P2P Messages
// ==============================

async function handleP2PMessage(event) {

    // --------------------------
    // Text message
    // --------------------------

    if (typeof event.data === "string") {

        let message;

        try {

            message = JSON.parse(event.data);

        } catch {

            console.log(
                "Peer:",
                event.data
            );

            return;
        }


        // Normal message

        if (message.type === "message") {

            const messages =
                document.getElementById("messages");

            messages.innerHTML +=
                `<p>Peer: ${message.message}</p>`;

        }


        // File started

        else if (message.type === "file-start") {

            receivingFile = true;

            receivedChunks = [];

            receivedFileName = message.name;

            receivedFileSize = message.size;

            receivedBytes = 0;

            console.log(
                "Receiving file:",
                receivedFileName
            );

            document.getElementById("fileStatus").innerText =
                `Receiving ${receivedFileName}...`;

        }


        // File completed

        else if (message.type === "file-end") {

            receivingFile = false;

            const blob = new Blob(
                receivedChunks
            );

            const url =
                URL.createObjectURL(blob);

            const link =
                document.createElement("a");

            link.href = url;

            link.download =
                "received_" + receivedFileName;

            link.click();

            URL.revokeObjectURL(url);

            console.log(
                "File received successfully!"
            );

            document.getElementById("fileStatus").innerText =
                `File received: ${receivedFileName}`;

            receivedChunks = [];

        }

        return;
    }


    // --------------------------
    // Binary file chunk
    // --------------------------

    if (event.data instanceof ArrayBuffer) {

        if (!receivingFile) {
            return;
        }

        receivedChunks.push(event.data);

        receivedBytes += event.data.byteLength;

        console.log(
            `Received: ${receivedBytes} / ${receivedFileSize} bytes`
        );

        document.getElementById("fileStatus").innerText =
            `Receiving: ${receivedBytes} / ${receivedFileSize} bytes`;

    }

}


// ==============================
// Send File
// ==============================

async function sendFile() {

    const fileInput =
        document.getElementById("fileInput");

    const file =
        fileInput.files[0];


    if (!file) {

        alert("Please select a file first.");

        return;
    }


    if (!dataChannel ||
        dataChannel.readyState !== "open") {

        alert(
            "WebRTC connection is not ready."
        );

        return;
    }


    console.log(
        "Sending file:",
        file.name
    );


    const fileStatus =
        document.getElementById("fileStatus");

    fileStatus.innerText =
        `Sending ${file.name}...`;


    const CHUNK_SIZE = 16 * 1024;


    // Send file information

    dataChannel.send(
        JSON.stringify({
            type: "file-start",
            name: file.name,
            size: file.size
        })
    );


    let offset = 0;


    while (offset < file.size) {

        const chunk =
            await file
                .slice(
                    offset,
                    offset + CHUNK_SIZE
                )
                .arrayBuffer();


        dataChannel.send(chunk);


        offset += chunk.byteLength;


        console.log(
            `Sent: ${offset} / ${file.size} bytes`
        );


        fileStatus.innerText =
            `Sending: ${offset} / ${file.size} bytes`;


        // Small pause to avoid overwhelming DataChannel

        await new Promise(
            resolve => setTimeout(resolve, 5)
        );

    }


    // Tell receiver file is complete

    dataChannel.send(
        JSON.stringify({
            type: "file-end"
        })
    );


    console.log(
        "File sent successfully!"
    );


    fileStatus.innerText =
        "File sent successfully!";

}


// ==============================
// WebRTC Signaling
// ==============================

webrtcSocket.onmessage = async (event) => {

    const message =
        JSON.parse(event.data);


    if (!peerConnection) {

        createPeerConnection();

    }


    // --------------------------
    // Offer
    // --------------------------

    if (message.type === "offer") {

        console.log(
            "Offer received!"
        );


        await peerConnection.setRemoteDescription(
            new RTCSessionDescription(
                message.offer
            )
        );


        const answer =
            await peerConnection.createAnswer();


        await peerConnection.setLocalDescription(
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


    // --------------------------
    // Answer
    // --------------------------

    else if (message.type === "answer") {

        console.log(
            "Answer received!"
        );


        await peerConnection.setRemoteDescription(
            new RTCSessionDescription(
                message.answer
            )
        );

    }


    // --------------------------
    // ICE Candidate
    // --------------------------

    else if (message.type === "candidate") {

        try {

            await peerConnection.addIceCandidate(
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


// ==============================
// Start WebRTC
// ==============================

async function startWebRTC() {

    createPeerConnection();


    dataChannel =
        peerConnection.createDataChannel(
            "fileTransfer"
        );


    setupDataChannel();


    const offer =
        await peerConnection.createOffer();


    await peerConnection.setLocalDescription(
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