# Third-Party Notices

Project **Atmos** (`atmos-desktop`) is licensed under the **Mozilla Public License 2.0 (MPL-2.0)**.  
Below is the verified inventory of direct frontend (`npm`) and backend (`Cargo`) dependencies, along with the transitive crate license distribution from `cargo metadata`.

## 1. Frontend Direct Dependencies (`package.json`)

### Runtime
| Package | Version | License |
| --- | --- | --- |
| `@tauri-apps/api` | `2.13.0` | `Apache-2.0 OR MIT` |
| `lucide-react` | `1.85.0` | `ISC` |
| `motion` | `14.14.0` | `MIT` |
| `react` | `19.3.1` | `MIT` |
| `react-dom` | `19.3.1` | `MIT` |

### Development & Build Tooling
| Package | Version | License |
| --- | --- | --- |
| `@eslint/js` | `10.0.1` | `MIT` |
| `@tailwindcss/vite` | `4.3.5` | `MIT` |
| `@tauri-apps/cli` | `2.13.0` | `Apache-2.0 OR MIT` |
| `@testing-library/dom` | `10.4.2` | `MIT` |
| `@testing-library/jest-dom` | `8.0.0` | `MIT` |
| `@testing-library/react` | `16.3.3` | `MIT` |
| `@types/node` | `26.6.11` | `MIT` |
| `@types/react` | `19.3.3` | `MIT` |
| `@types/react-dom` | `19.3.0` | `MIT` |
| `@vitejs/plugin-react` | `6.3.0` | `MIT` |
| `eslint` | `10.16.0` | `MIT` |
| `eslint-plugin-react-hooks` | `7.1.1` | `MIT` |
| `eslint-plugin-react-refresh` | `0.5.8` | `MIT` |
| `globals` | `17.14.0` | `MIT` |
| `jsdom` | `31.0.1` | `MIT` |
| `tailwindcss` | `4.3.5` | `MIT` |
| `typescript` | `5.9.3` | `Apache-2.0` |
| `typescript-eslint` | `8.74.0` | `MIT` |
| `vite` | `8.4.0` | `MIT` |
| `vitest` | `5.1.2` | `MIT` |

## 2. Rust Direct Dependencies (`src-tauri/Cargo.toml`)

| Crate | Version | License | Repository |
| --- | --- | --- | --- |
| `base64` | `0.23.1` | `MIT OR Apache-2.0` | https://github.com/marshallpierce/rust-base64 |
| `rusqlite` | `0.43.0` | `MIT` | https://github.com/rusqlite/rusqlite |
| `rustfft` | `6.4.1` | `MIT OR Apache-2.0` | https://github.com/ejmahler/RustFFT |
| `serde` | `1.0.229` | `MIT OR Apache-2.0` | https://github.com/serde-rs/serde |
| `serde_json` | `1.0.154` | `MIT OR Apache-2.0` | https://github.com/serde-rs/json |
| `tauri` | `2.13.0` | `Apache-2.0 OR MIT` | https://github.com/tauri-apps/tauri |
| `tauri-build` | `2.8.0` | `Apache-2.0 OR MIT` | https://github.com/tauri-apps/tauri |
| `thiserror` | `2.0.21` | `MIT OR Apache-2.0` | https://github.com/dtolnay/thiserror |
| `wasapi` | `0.28.0` | `MIT` | https://github.com/HEnquist/wasapi-rs |
| `windows` | `0.62.2` | `MIT OR Apache-2.0` | https://github.com/microsoft/windows-rs |

## 3. Transitive Rust Crate License Distribution (`cargo metadata`)

All transitive Rust dependencies use permissive (`MIT`, `Apache-2.0`, `BSD-3-Clause`, `ISC`, `Zlib`, `Unicode-3.0`, `0BSD`, `CC0-1.0`, `Unlicense`) or `MPL-2.0` / dual-licensed `MIT OR Apache-2.0 OR LGPL-2.1-or-later` terms compatible with `MPL-2.0`:
- `MIT OR Apache-2.0` / `Apache-2.0 OR MIT` / `MIT/Apache-2.0`: 238 crates
- `MIT`: 101 crates
- `Unicode-3.0`: 18 crates
- `Zlib OR Apache-2.0 OR MIT`: 17 crates
- `Unlicense OR MIT` / `Unlicense/MIT`: 17 crates
- `MPL-2.0`: 5 crates
- `BSD-3-Clause` / dual-licensed BSD-3-Clause variants: 7 crates
- `Apache-2.0 WITH LLVM-exception` variants: 4 crates
- `MIT OR Apache-2.0 OR LGPL-2.1-or-later`: 2 crates (usable under `MIT` or `Apache-2.0`)
- `Zlib` / `Apache-2.0` / `ISC` / `0BSD` / `CC0-1.0` variants: 8 crates

No GPL-only or AGPL-only dependencies are present in the dependency graph.
