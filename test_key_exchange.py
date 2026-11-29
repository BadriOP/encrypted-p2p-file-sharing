from backend.key_exchange import (
    generate_key_pair,
    serialize_public_key,
    load_public_key,
    derive_shared_key
)


# Peer A
private_a, public_a = generate_key_pair()

# Peer B
private_b, public_b = generate_key_pair()


# Exchange public keys
public_a_bytes = serialize_public_key(public_a)
public_b_bytes = serialize_public_key(public_b)


# Load received public keys
received_public_a = load_public_key(public_a_bytes)
received_public_b = load_public_key(public_b_bytes)


# Generate shared keys
shared_key_a = derive_shared_key(
    private_a,
    received_public_b
)

shared_key_b = derive_shared_key(
    private_b,
    received_public_a
)


print("Peer A shared key:", shared_key_a.hex())
print("Peer B shared key:", shared_key_b.hex())

print("\nKeys match:", shared_key_a == shared_key_b)