import hashlib


def calculate_file_hash(data):
    return hashlib.sha256(data).hexdigest()