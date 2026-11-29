from backend.encryption import generate_key, encrypt_data, decrypt_data


original_data = b"Hello, this is a secret file!"

key = generate_key()

nonce, encrypted_data = encrypt_data(original_data, key)

print("Original:", original_data)
print("Encrypted:", encrypted_data)

decrypted_data = decrypt_data(nonce, encrypted_data, key)

print("Decrypted:", decrypted_data)

if original_data == decrypted_data:
    print("Encryption/Decryption successful!")