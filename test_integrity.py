from backend.integrity import calculate_file_hash


data = b"Hello! This file is being transferred securely."

file_hash = calculate_file_hash(data)

print("SHA-256 Hash:")
print(file_hash)