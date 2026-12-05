# Third-party notices

## OCRia-nano-1 (bill reading)

Book Buddha reads scanned bills and photos with the **OCRia-nano-1** model by **LlamaIndex**
(original: https://huggingface.co/llamaindex/OCRia-nano-1), run on this PC through LiteParse
(`@llamaindex/liteparse`). The model is used unmodified. It is shipped in
`assets/ocr-models/ocria-nano`, and its licence text is in
`assets/ocr-models/ocria-nano/LICENSE` (the licence's attribution clause, section 7, is met by this
notice, that link and that copy of the licence). This notice does not suggest endorsement by
LlamaIndex.

## Test fixtures: Indian GST invoices

Some test bills (`src/ocr/fixtures/hf-*`) are taken from the Hugging Face dataset
**`Divya52/indian-gst-invoices`**, licensed **CC BY 4.0**
(https://creativecommons.org/licenses/by/4.0/). The sample images were read by the OCR and
the texts are used as parser test input; no changes were made to the answers they are checked
against.
