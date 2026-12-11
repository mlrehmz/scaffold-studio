# Local AI

Scaffold Studio can run text generation, speech recognition, and embeddings locally. Local model output is treated as a draft; the Rust core remains responsible for validating design changes.

## Text models

The Activity workspace uses **LFM3 1.7B Q4_K_M** with the local llama.cpp server. Start the runtime in a separate terminal before opening the assistant.

```sh
make model-lfm3
```

This target expects the installed `llama-server` and model artifact. The model setup target is `make local-ai-model` after `make local-ai-setup`. The Activity endpoint defaults to `http://127.0.0.1:9931/v1/chat/completions`. To use an existing compatible runtime, set `STUDIO_ACTIVITY_MODEL_URL` on the Bun server.

The Design Scratchpad uses NanoI1. To work in Design with NanoI1 while Activity uses LFM3, point the two endpoints at separate runtime instances. The supplied default launch targets both use port 9931. Use `STUDIO_PROPOSER=rules` to run without an inference runtime. Activity export then uses the deterministic Rust rendering.

## Speech and embeddings

The application includes local speech recognition and browser based embedding support. Model setup and execution happen on the user's device; first use may download model files.

## Runtime notes

Small local models can return malformed or incomplete output. The application handles invalid proposals through its normal validation and fallback paths. CPU speed and output quality depend on the device and model.
