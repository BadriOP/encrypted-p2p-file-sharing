const messages = document.getElementById("messages");
const connectionStatus = document.getElementById("connectionStatus");
const fileStatus = document.getElementById("fileStatus");

const socket = new WebSocket("ws://127.0.0.1:8000/ws");


socket.onopen = function () {

    connectionStatus.textContent = "Secure connection available";

    addMessage("Connected to P2P server.");
};


socket.onmessage = function (event) {

    const message = event.data;

    if (message.startsWith("PUBLIC_KEY:")) {
        return;
    }

    if (message.startsWith("FILE_START:")) {

        addMessage("Receiving encrypted file...");

        return;
    }

    if (message.startsWith("FILE_CHUNK:")) {

        return;
    }

    if (message.startsWith("FILE_END:")) {

        addMessage("File transfer completed.");

        return;
    }

    addMessage("Peer: " + message);
};


socket.onclose = function () {

    connectionStatus.textContent = "Disconnected";
};


socket.onerror = function () {

    connectionStatus.textContent = "Connection error";
};


function sendMessage() {

    const input = document.getElementById("messageInput");

    const message = input.value.trim();

    if (message === "") {
        return;
    }

    socket.send(message);

    addMessage("You: " + message);

    input.value = "";
}


function addMessage(message) {

    const messageElement = document.createElement("p");

    messageElement.textContent = message;

    messages.appendChild(messageElement);

    messages.scrollTop = messages.scrollHeight;
}


function sendFile() {

    const fileInput = document.getElementById("fileInput");

    if (fileInput.files.length === 0) {

        fileStatus.textContent = "Please select a file.";

        return;
    }

    const file = fileInput.files[0];

    fileStatus.textContent =
        "File selected: " + file.name;

    addMessage(
        "Selected file: " + file.name
    );
}