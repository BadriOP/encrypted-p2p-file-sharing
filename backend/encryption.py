import os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def generate_key():
    return AESGCM.generate_key(bit_length=256)


def encrypt_data(data, key):
    nonce = os.urandom(12)
    aes = AESGCM(key)

    encrypted_data = aes.encrypt(nonce, data, None)

    return nonce, encrypted_data


def decrypt_data(nonce, encrypted_data, key):
    aes = AESGCM(key)

    decrypted_data = aes.decrypt(nonce, encrypted_data, None)

    return decrypted_data