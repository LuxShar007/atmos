# Atmos Peach — Device Policy

## 1. Device Fingerprint
Atmos computes a privacy-minimizing one-way fingerprint in `src-tauri/src/licensing/mod.rs`:
- Reads Windows `MachineGuid` from `HKLM\SOFTWARE\Microsoft\Cryptography`.
- Hashes `"atmos-peach-v1:" + MachineGuid` with `SHA-256`.
- **Never** collects or transmits raw MAC addresses, motherboard serials, or raw `MachineGuid`.

## 2. Device Limits (1, 3, or 5 Devices) & Transfer
- Each **Atmos Peach** license enforces the purchased tier's active machine limit (`1`, `3`, or `5` simultaneous Windows devices).
- Activation beyond the purchased limit is rejected with a clear message explaining how to deactivate an existing slot.
- Never silently deactivates another customer device.
- Customers can deactivate a slot directly in **Atmos → Settings → License** or via the time-limited email-verified **Manage Devices** page (`/manage`), allowing clean transfers when reinstalling Windows or replacing a PC.
