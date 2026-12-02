# CompressPath: how compact prostate-tissue classifiers hold up under compression and resolution loss

Rwanda has about 14 practicing pathologists, roughly 1.1 per million people. The United States has around 60 per million (McHugh, 2020). Hospitals cope with telepathology: rural referral centers send static images for triage (Mpunga et al., 2016), and some sites run live review over videoconferencing (Manirakiza et al., 2023). Those images cross slow networks, so they get compressed and resized before anyone looks at them.

A pathologist can usually work around a blurry image. A classifier trained on clean scans may not. Earlier studies have looked at how image corruption and compression affect pathology classifiers (see the table below), so this project does not claim to open the topic. It asks a narrower question: for two compact architectures on one prostate patch-classification task, what do JPEG compression and resolution loss do, with and without training on degraded images?

So I asked the question early, while the choices are still open. What do compression and resolution loss do to compact classifiers, and which model and training approach holds up best? The answer here comes from public data, a controlled comparison of two architectures, and a test bench anyone can use to check their own model the same way.

This is my ALU capstone (BSc Software Engineering, Machine Learning track, supervised by Emmanuel Adjei). It has two parts. The first is the evidence: MobileNetV3-Small and ShuffleNetV2-x1.0, each trained twice on SICAPv2 (once on clean patches, once on a mix of clean and degraded ones), then tested on a dataset none of them had seen, under nine levels of JPEG compression and resolution loss. The second is a small web app where a researcher, a telepathology lab or a pipeline developer picks a model and a transfer condition and sees what degradation does to the prediction and the file size. You can upload your own checkpoint and run it through the same conditions.

The app is live at https://degradation-aware-prostate-grading.vercel.app/, backed by an API on Railway at https://degradation-aware-prostate-grading-production.up.railway.app.

Technical report (PDF, 5 pages): [Robustness of Compact Prostate Tissue Classifiers Under Image Compression and Resolution Loss](https://drive.google.com/file/d/1M_NqknmM3C4vo8WqoEa6IVPDn1eB0vWl/view?usp=sharing)

Technical walkthrough video: [Compress Path: Technical Walkthrough](https://www.youtube.com/watch?v=f0_nBDb0N10)

Short version: ShuffleNet trained on degraded images barely notices the damage. The clean-trained models fall apart once resolution drops.

## Quick start for reviewers

Contents: [Quick start](#quick-start-for-reviewers) · [Why this question](#why-this-question) · [Research questions](#research-questions) · [Repository layout](#repository-layout) · [Results](#results) · [How training worked](#how-training-worked) · [Scope versus the proposal](#scope-versus-the-proposal) · [Running the app](#running-the-app) · [Running a batch](#running-a-batch) · [API](#api) · [Limitations](#limitations) · [Data](#data)

| I want to | Do this |
|-----------|---------|
| Try the tool without installing anything | Open the [hosted app](https://degradation-aware-prostate-grading.vercel.app/), go to Tool, and drop in a patch. `app/frontend/public/samples/` has four sample patches (NC, G3, G4, G5). Batch mode, with a labels file and Excel or CSV download, is on the same page. |
| Run the app on my machine | Start the backend, then the frontend, as in [Running the app](#running-the-app). CPU only, no GPU. |
| Run the tests | `pytest` in `app/backend` (63 tests) and `npm test` in `app/frontend` (18 tests). See [Running the tests](#running-the-tests). |
| See the numbers behind the report | Open `app/Prostate_Robust_Notebook.ipynb`. Its saved outputs hold every table and figure, with Part 6 the post-hoc analysis and Part 7 the exploratory codec benchmark. The [results section](#results) below summarises them. |
| Re-run the experiments | Upload the notebook to Google Colab and put the datasets on Drive in the layout shown under [How training worked](#how-training-worked). Parts 1 to 5 train the models and need a GPU. Parts 6 and 7 train nothing: they evaluate the saved checkpoints, and Part 7 was run on a CPU runtime. Neither dataset is in this repository (see [Data](#data)). |
| Check what was and was not done | [Scope versus the proposal](#scope-versus-the-proposal) lists each item and its status, including the two things not done. |

## Why this question

Prostate cancer is the second most commonly diagnosed cancer in men worldwide and the fifth leading cause of cancer death among them (Bray et al., 2024). Men of African descent tend to present with more aggressive disease and die from it at higher rates (Rebbeck et al., 2013). Nzeyimana et al. (2021) looked at how advanced prostate cancer is diagnosed at the community level in Rwanda. The cases are there. Diagnosis is what's slow.

Earlier work has looked at how degraded images affect automated pathology tools:

| Study | What they did | What it did not cover |
|-------|---------------|-----------------------|
| Doyle et al. (2010) | Assessed how JPEG2000 compression affects a computer-aided detection system for prostate carcinoma in histological sections. | Carcinoma detection, not Gleason grading. JPEG2000, not ordinary JPEG. No resolution loss or training on compressed images is described. |
| Chen et al. (2020) | Three use cases (nuclei segmentation, lymph node metastasis segmentation, lymphocyte detection) under JPEG and JPEG2000. Adding JPEG2000-compressed images to training partly recovered the lost F-score for nuclei segmentation. | Training on compressed images was tried for one task only. No architecture comparison. Not prostate. |
| Zhang et al. (2022) | Benchmarked 13 network architectures, including MobileNetV2 and ShuffleNet, under nine corruptions (including JPEG compression and pixelation) on PatchCamelyon and LocalTCT. Accuracy dropped sharply and confidence estimates were unreliable. | Not prostate Gleason grading. Corruptions were injected into validation images for evaluation, not used in training. |
| Ji et al. (2026) | Lung tumour segmentation. MobileNetV3 handled JPEG2000 better than ResNet-18, ResNet-50 and a Transformer. | Models were trained on lossless images only. No resolution loss and no ShuffleNetV2. |

Zhang et al. rules out any claim that image-degradation benchmarking in pathology is unexplored, and this project does not make one. The reviewed studies do not establish how matched degradation-aware training affects these two compact architectures on this prostate patch-classification task under the selected JPEG and resolution conditions. That is the question tested here, on public data, and the results are paired estimates on a fixed test set. They do not establish clinical performance.

Ji et al. is why MobileNetV3 is here. ShuffleNetV2 (Ma et al., 2018) is the second model because it was designed around measured inference speed on real devices, not just FLOP counts. With the four-class heads used here, the MobileNetV3-Small model has 1,521,956 parameters and the ShuffleNetV2-x1.0 model has 1,257,704, so they are of similar size.

## Why test this early

Gleason grading models are well established. The paper behind SICAPv2 (Silva-Rodriguez et al., 2020) describes one. My question is a different one: does a compact classifier's accuracy survive the compression and downsampling that telepathology forces on images, and does training on degraded data help?

If a model falls apart on a half-resolution patch, it is better to learn that now, with public data and a notebook, than after someone has built a workflow around it.

The degradation here is simulated with JPEG compression and downscaling. It stands in for real network transmission or phone microscopy and is not a validated substitute. Nothing in this repo is a clinical recommendation, and I did not test deployment outcomes, queue times or agreement between pathologists.

## Research questions

1. Does training on a mix of clean and degraded patches improve macro F1 and per-class recall under JPEG compression, resolution loss, and both combined?
2. How much clean-image accuracy does each architecture give up when trained on degraded data?
3. Does the benefit of degradation-aware training differ between MobileNetV3-Small and ShuffleNetV2?
4. Which architecture and training approach is the better candidate to investigate first for a low-bandwidth referral setting?

Answers are in the [results section](#results) below.

## Repository layout

```
degradation-aware-prostate-grading/
  README.md
  app/
    Prostate_Robust_Notebook.ipynb   training, evaluation, post-hoc analysis and codec benchmark (Colab)
    backend/                 FastAPI inference server
      main.py                routes: /, /models, /conditions, /infer
      model_utils.py         architecture builders, checkpoint loading, inference
      degradation.py         the nine transmission conditions used by the app
      schemas.py             Pydantic response models
      requirements.txt
      requirements-dev.txt   test dependencies
      tests/                 pytest suite: unit, integration and error-handling tests
      checkpoints/           the four trained .pth files (about 5 to 6 MB each)
    frontend/                React 19 + Vite + Tailwind 4 app with four pages (Home, Tool, Findings, Privacy)
      src/App.jsx            the routes
      src/pages/             Home, Tool, Findings, Privacy (Tool holds the single-patch state)
      src/components/        Header, Footer, FileDropZone, ModelSelector, ConditionSelector, ResultsPanel, BatchUpload,
                             BatchStatus, RunHeader, DiagnosisNote, ScoreBars, Playground
      src/batch/             batch mode: useBatch (state and the run loop), labels (the true-labels file), results (the results table)
      src/files/             the CSV and Excel formats
      src/api.js             the one call to POST /infer
      src/errors.js          the messages shown when something fails
      src/styles.js          class strings shared by components
      src/useScrollIntoViewOnMount.js  brings new results into view
      src/constants.js       API address, model list and transmission conditions
```

The training notebook is `app/Prostate_Robust_Notebook.ipynb`. It runs every experiment in order, and its saved outputs include all the numbers below. Parts 1 to 5 train and evaluate the models, Part 6 is a post-hoc analysis of the saved models, and Part 7 is an exploratory codec benchmark. To retrain, you'll also need the datasets on Google Drive. More on that below.

## Results

### Clean SICAPv2 validation

Validation used 15 patients who were kept out of training entirely (1,957 patches). I report macro F1 throughout. The classes are imbalanced, so plain accuracy would make the models look better than they are.

Before any degradation training, I ran a six-step ablation on each architecture, changing one thing at a time:

| Exp | Pretrained | Weight decay | Dropout | Class weights | Dense head | MobileNet F1 | ShuffleNet F1 |
|-----|-----------|--------------|---------|---------------|------------|--------------|---------------|
| A | no | | | | | 0.505 | 0.611 |
| B | yes | | | | | 0.657 | **0.732** |
| C | yes | 1e-4 | 0.3 | | | 0.662 | 0.732 |
| D | yes | | | yes | | 0.657 | 0.710 |
| E | yes | 1e-4 | 0.3 | yes | | **0.672** | 0.712 |
| F | yes | 1e-4 | 0.3 | yes | yes | 0.671 | 0.690 |

ImageNet pretraining was the only change that made a real difference. After that, every config landed within a couple of hundredths of the others. With one seed per run, I wouldn't trust that ordering much. I still carried the top scorer forward for each architecture: Exp E for MobileNet and Exp B for ShuffleNet.

I then retrained those two configs with degradation augmentation. On clean SICAPv2 they scored 0.665 (MobileNet, down from 0.672) and 0.737 (ShuffleNet, up from 0.732). That answers question 2: on clean data, the augmentation cost basically nothing.

### Zurich TMA, the real test

The proposal planned to test on a held-out slice of SICAPv2. I went further and also used Zurich TMA (3,055 patches) as a fully external test set. It comes from a different lab, so it brings real differences in staining and scanning. None of it was used for training or model selection.

| Condition | MN-Clean | MN-Deg | SN-Clean | SN-Deg |
|-----------|---------:|-------:|---------:|-------:|
| clean | 0.340 | 0.578 | 0.517 | 0.533 |
| jpeg75 | 0.317 | 0.578 | 0.569 | 0.565 |
| jpeg50 | 0.307 | 0.581 | 0.578 | 0.568 |
| jpeg25 | 0.266 | 0.570 | 0.569 | 0.569 |
| res256 | 0.219 | 0.506 | 0.430 | 0.585 |
| res128 | 0.178 | 0.454 | 0.334 | 0.597 |
| res256_jpeg50 | 0.197 | 0.509 | 0.411 | 0.603 |
| res128_jpeg25 | 0.134 | 0.449 | 0.292 | 0.599 |
| stress_res64_jpeg25 | 0.184 | 0.319 | 0.171 | 0.548 |
| mean | 0.238 | 0.505 | 0.430 | **0.574** |

Here's how the four questions come out.

Question 1, does degradation-aware training help? Yes, for both architectures. Mean macro F1 went from 0.238 to 0.505 for MobileNet and from 0.430 to 0.574 for ShuffleNet. Most of the gain shows up under resolution loss. JPEG compression on its own turned out to be fairly harmless, and SN-Clean handled it fine before collapsing to 0.17 under the stress condition.

Question 2, what does it cost? Almost nothing on clean SICAPv2 (see above). On clean Zurich, the degraded models actually came out ahead.

Question 3, does the benefit differ by architecture? It does, and not in the way I expected. SN-Deg is nearly flat across all nine conditions. It even scores slightly higher under the stress condition (0.548) than on clean Zurich (0.533), and that stress condition was held out of training. MN-Deg improves everywhere, including a big jump on clean Zurich images (0.578 vs 0.340). That suggests the augmentation also made MobileNet less sensitive to the change of dataset. But it still drops to 0.319 under the stress condition. Ji et al. found MobileNetV3 to be the most robust of the backbones they tested, but here ShuffleNetV2 held up better once resolution loss was involved. The task, tissue and compression differ between the two studies, and each architecture here has its own training recipe, so this is not a direct comparison.

Question 4, which one would I take into a pilot first? SN-Deg. It has the best mean and the flattest curve.

Some honest caveats. Every model loses ground just from switching datasets, even before any degradation. Part of that is class mix (Zurich is mostly G3, while SICAPv2 validation is mostly NC and G4). Each model also leans toward one class on Zurich: MN-Clean over-calls G5, SN-Clean over-calls NC, and SN-Deg over-calls G3. Under the stress condition, SN-Deg only finds 16% of G5 patches, though when it does call G5 it's right 86% of the time. None of these models is ready for clinical use, and I'm not claiming they are.

### Codec benchmark (exploratory)

After the defence I compared classic JPEG with JPEG 2000, AVIF and JPEG XL on the Zurich patches, using the four saved models without retraining (Part 7 of the notebook). Each newer codec was set to the mean file size of JPEG Q=75, 50 and 25, which is 71.39, 47.26 and 30.50 KB per patch, or 86.6%, 91.2% and 94.3% smaller than the PNG.

- At the same file size, all three newer codecs score higher than JPEG on PSNR and SSIM. AVIF gains 3.7, 3.2 and 2.6 dB of PSNR at the three sizes.
- Macro F1 does not follow image quality. Against JPEG at the same size, 11 of the 36 comparisons are above zero, 14 are below zero and 11 include zero (95% intervals, resampling tissue cores), and the largest difference is 0.051. MN-Clean scores higher with every other codec, SN-Clean and SN-Deg score lower with JPEG XL, and AVIF shows no measurable loss against JPEG for either degradation-trained model.
- Savings of 90% or more against PNG came only from lossy settings (91.2% at the Q=50 size and 94.3% at Q=25), which change the pixels. Lossless JPEG XL, WebP and JPEG 2000 saved 22.7%, 20.5% and 13.6% against PNG.
- Encoding takes 64 to 259 times as long as JPEG, and decoding up to 25 times as long (JPEG 2000).

This is exploratory. The models were not trained on these codecs, file sizes are matched on average, and PSNR, SSIM and macro F1 cannot show that an image has no visible or diagnostic loss. No reader study was done.

## How training worked

This is a summary. The notebook has the full details.

- Patches are 512x512 from SICAPv2. They're resized to 224x224 for the network and normalized with the usual ImageNet stats.
- The split is at patient level. The 15 validation patient IDs are hardcoded so they can't leak into training.
- Training runs in two phases: 2 warmup epochs on the head only, then up to 20 epochs of full fine-tuning. Early stopping watches val macro F1 (patience 5), and the learning rate halves when progress stalls.
- For degradation training, each sample gets a random condition from the training pool of eight: clean (no degradation), jpeg75, jpeg50, jpeg25, res256, res128, res256_jpeg50 and res128_jpeg25. `stress_res64_jpeg25` is evaluation only.
- Degradation is applied to the 512px source patch before resizing, so the model sees what a receiver would actually get. Resolution loss means shrinking to N pixels and scaling back up, which leaves the blur you'd expect.
- The seed is fixed at 42, with one run per experiment. That's the biggest weakness of the study. A few seeds per config would make the ablation far more convincing.

One more thing the proposal is careful about, and I want to be too: synthetic JPEG and downscaling stand in for real network transmission or phone microscopy. They aren't a validated substitute. I didn't test anything about deployment, queue times or agreement between pathologists.

The notebook was written for Google Colab and expects this layout on Drive:

```
MyDrive/capstone/
  SICAPv2/
    images/
    wsi_labels.xlsx
    partition/manifest_train.csv
    partition/manifest_val.csv
  zurich_data/
    images/
    manifest.csv
```

Each experiment writes its result to `checkpoints/empirical/results_registry.json`, and later cells read the best config back from there. Run All works from top to bottom without any manual edits.

## Scope versus the proposal

The proposal promised more than I finished. This table shows where each item ended up.

| Planned in the proposal | Status | Notes |
|-------------------------|--------|-------|
| Train MobileNetV3-Small and ShuffleNetV2, clean and degradation-aware | Done | Each architecture uses its own config, picked by a six-step ablation |
| Evaluate under JPEG, downsampling and both combined | Done | Nine conditions, one of them held out of training as a stress test |
| Macro F1 and per-class recall | Done | See Results |
| Independent test set | Done, extended | Zurich TMA, a different lab, used only for testing |
| React and FastAPI MVP: upload an image, pick a model and a transfer condition, see predictions and file sizes | Done | |
| Test your own model in the tool | Done | Custom checkpoint upload |
| Upload a labelled batch and export results as CSV | Done | Up to 200 patches with one model and one condition. The results file (Excel or CSV) has each prediction and whether it matches the true label; it has no summary scores |
| Patient-level uncertainty (entropy), ROC-AUC, sensitivity, specificity, processing time | Partly done | Part 6 of the notebook computes entropy (per patch and per tissue core, not per patient), one-vs-rest ROC-AUC, sensitivity, specificity and single-image CPU latency. The app does not return processing time |
| Accuracy versus file size trade-off table | Partly done | The app shows file sizes per image. The README results report F1 only |
| TensorFlow and Keras implementation | Changed | PyTorch instead, with timm for MobileNetV3 and torchvision for ShuffleNetV2 |
| `/predict` endpoint for one image | Done, renamed | `POST /infer`. It returns file sizes but not processing time |
| 50 epochs, cosine decay, matched hyperparameters | Changed | Up to 20 epochs after a 2-epoch head warm-up, with early stopping and ReduceLROnPlateau |
| Backend tests | Done | 63 tests pass |

Two things the defence panel asked for were not done: a comparison with larger models, and validation with laboratory staff and prostate cancer specialists. The results here therefore say nothing about whether compact models are the better choice over larger ones, or about use with real clinical images.

## Running the app

The app is a FastAPI backend with a React frontend. The API runs on Railway and the frontend on Vercel (links at the top). The steps below run both locally.

You'll need Python 3.10 or newer (the backend uses `X | None` type hints) and Node 20 or newer.

### Backend

```bash
cd app/backend
python -m venv venv
source venv/bin/activate        # on Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app
```

The API only accepts browser calls from the deployed frontend. To let the local frontend call it, set `ALLOWED_ORIGINS=http://localhost:5173` before starting it (PowerShell: `$env:ALLOWED_ORIGINS="http://localhost:5173"`).

The API runs at http://localhost:8000. All four checkpoints load at startup, so the first request isn't slow. Everything runs on CPU.

### Frontend

```bash
cd app/frontend
npm install
npm run dev
```

Open http://localhost:5173. The frontend calls the deployed API by default, but that API only accepts calls from the deployed frontend, so locally you need your own backend: create `app/frontend/.env` containing `VITE_API_URL=http://localhost:8000` and start the backend with `ALLOWED_ORIGINS=http://localhost:5173`.

### Running the tests

The labels reader, the CSV and Excel writers and the results table of the batch mode have 18 tests in the frontend, which use Node's built-in test runner:

```bash
cd app/frontend
npm test
```

For the backend:

```bash
cd app/backend
pip install -r requirements-dev.txt
pytest -v
pytest -m "not slow"            # skip tests that run the real checkpoints
```

The suite in `app/backend/tests/` has 63 tests in three files:

| File | Type | What it covers |
|------|------|----------------|
| `test_degradation.py` | Unit | The nine conditions: output identical to the notebook's pipeline, size rule, lossless baseline, payload size ordering, tiny and grayscale images |
| `test_model_utils.py` | Unit | Model loading and caching, custom checkpoint round trip, rejection of corrupt or mismatched checkpoints, inference output |
| `test_api.py` | Integration, error handling, performance | Every route, all models against the best and worst condition, 400/413/422/500/503 responses (including refusing to predict when a model's weights are missing), and a warm-request latency check |

### Using it

The app is a test bench for seeing how degradation changes a model's output. The label it shows is an experimental output, not a diagnosis. The site has a home page on the purpose of the tool, and a Findings page with the method, the headline result and the answers to the four research questions. The tool stores no user data, so there is no login. There are four labels:

| Label | Meaning |
|-------|---------|
| NC | Non-cancerous tissue |
| G3 | Gleason pattern 3 |
| G4 | Gleason pattern 4 |
| G5 | Gleason pattern 5 |

G3 versus G4 is the hard boundary. Almost every model in this project loses most of its points there.

1. Drop a tissue patch (PNG or JPG, ideally square) onto the upload area.
2. Pick a model. SN-Deg is the default because it did best.
3. Pick a transmission condition.
4. Click Run inference.

You'll see the model's output label, a probability bar for each class, and the original and degraded images side by side with their file sizes. You can upload your own `.pt` or `.pth` checkpoint too. The selected model card only sets the architecture, and your file replaces its weights, so it has to match that architecture and head shape or loading fails. The selected card then shows a "Your weights" tag, the result is labelled "custom weights", and Remove returns to the built-in weights.

### Running a batch

1. On the Tool page, switch to Batch and add up to 200 patches (PNG or JPG). Each filename may appear only once.
2. Optionally choose a labels CSV. It has the columns `filename` and `label`, separated by commas. Labels are NC, G3, G4 or G5, and filenames include the extension. Matching ignores case, extra columns are ignored, and a row with an empty label leaves that patch unlabelled.

   ```csv
   filename,label
   patch_001.png,G3
   patch_002.png,NC
   ```

3. Pick one model and one condition, and click Run batch. The page shows progress and any failed patches. You can cancel.
4. Click Download Excel. The file opens with its columns sized to their contents and the header row frozen. For plain text, use the Export as CSV link under the button, which holds the same rows. A CSV cannot store column widths.

Each results file has one row per patch with these columns: `filename`, `status` (`done`, `failed` or `not_run`), `true_label`, `predicted_label`, `match` (`yes` or `no`, blank without both labels), `confidence_percent` (for the predicted label), `prob_NC`, `prob_G3`, `prob_G4`, `prob_G5`, `model`, `custom_weights`, `condition`, `original_size_kb`, `degraded_size_kb` and `error`. A labels CSV added after the run is applied when you download, without running again. In the CSV, a text value that a spreadsheet would read as a formula is written with a leading apostrophe. The Excel file stores text as text, so it needs none.

The browser sends the patches to `POST /infer` one at a time. It reads the labels file and builds the results file itself, so neither is uploaded. A patch that cannot be read or is too large is marked `failed` and the run continues. If the server cannot be reached or the custom weights do not load, the run stops; finished rows can still be downloaded, and running again starts from the first patch. Leaving the Tool page ends the run and discards the batch.

## API

| Method | Path | What it does |
|--------|------|--------------|
| GET | `/` | Health check, returns `{"status": "ok"}` |
| GET | `/models` | Lists the model names |
| GET | `/conditions` | Lists the condition IDs |
| POST | `/infer` | Degrades the image, runs the model, returns the result |

`/infer` takes multipart form data:

| Field | Required | Example |
|-------|----------|---------|
| `image` | yes | a PNG or JPG file |
| `model_name` | yes | `SN-Deg` |
| `condition_id` | yes | `res128_jpeg25` |
| `checkpoint` | no | a `.pth` state dict |

Example:

```bash
curl -X POST http://localhost:8000/infer \
  -F image=@patch.png \
  -F model_name=SN-Deg \
  -F condition_id=res128_jpeg25
```

The response includes `predicted_grade`, `top_confidence`, one `probabilities` entry per class (in percent), `model_used`, `condition_used`, `original_size_kb`, `degraded_size_kb`, `degraded_image_b64` (the degraded image as a base64 PNG) and `custom_checkpoint` (true when the weights came from an upload).

### Models

| Name | Architecture | Training | Checkpoint |
|------|--------------|----------|------------|
| MN-Clean | MobileNetV3-Small (timm) | clean, Exp E config | `mobilenet_ExpE_clean.pth` |
| MN-Deg | MobileNetV3-Small (timm) | degraded, Exp E config | `mobilenet_degradation_degradation.pth` |
| SN-Clean | ShuffleNetV2-x1.0 (torchvision) | clean, Exp B config | `shufflenet_ExpB_clean.pth` |
| SN-Deg | ShuffleNetV2-x1.0 (torchvision) | degraded, Exp B config | `shufflenet_degradation_degradation.pth` |

Head shapes have to match the saved weights exactly, so `MODEL_CONFIGS` in `model_utils.py` spells them out per model. MN-Clean was saved with a plain linear head, while MN-Deg has dropout in front of its linear layer. That's why they get separate entries even though both use the Exp E config. If a bundled checkpoint file is missing, the server refuses to start, and a request for that model gets a 503. It never predicts with random weights.

### Conditions in the app

The app applies the same nine conditions as the notebook, with the same ids and the same order of operations: shrink with bilinear resampling, enlarge back with bilinear resampling, then JPEG (subsampling 4:2:0, no optimisation). For a 512 by 512 patch the output is identical to the notebook's, which a test checks pixel for pixel. Other sizes are shrunk by the same factors (0.5, 0.25, 0.125) instead of fixed pixel targets.

| ID | What happens |
|----|--------------|
| `clean` | lossless PNG, no degradation |
| `jpeg75` | JPEG quality 75 |
| `jpeg50` | JPEG quality 50 |
| `jpeg25` | JPEG quality 25 |
| `res256` | shrunk to 256 px, enlarged back |
| `res128` | shrunk to 128 px, enlarged back |
| `res256_jpeg50` | shrunk to 256 px, enlarged back, then JPEG 50 |
| `res128_jpeg25` | shrunk to 128 px, enlarged back, then JPEG 25 |
| `stress_res64_jpeg25` | shrunk to 64 px, enlarged back, then JPEG 25 (never seen in training) |

`degraded_size_kb` is the size of the encoded bytes that decode to the image the model sees. For the JPEG conditions that is the JPEG of the enlarged image, so for the combined conditions it is larger than a JPEG of the shrunken image would be. For the resize-only conditions it is the lossless PNG of the shrunken image, which a receiver can enlarge to exactly the image the model sees. For `clean` it is the PNG. The result panel shows the uploaded file size, this size and the change between them (for example "534 KB to 71 KB (-87%)"). The comparison is against the file you uploaded, so a JPEG upload gives a smaller saving than a PNG upload.

The two extra conditions that earlier versions of the app offered (`res025_jpeg50` and `res025_jpeg10`) were removed because they were not part of the experiment. The sample patches in `report/demo_patches_extreme/` were chosen with `res025_jpeg10` and have to be re-chosen with `stress_res64_jpeg25` before they are used as a demonstration.

## Limitations

- CORS only allows the deployed frontend (`ALLOWED_ORIGINS` overrides it). This stops other websites from calling the API from a visitor's browser, but it is not authentication: anyone can still call the API directly, for example with `curl`.
- Without `VITE_API_URL` set, the frontend calls the deployed Railway API, not a local backend.
- Every number in the results comes from a single seed.
- The checkpoint upload box says `.pt`, but it accepts `.pt` and `.pth`. Either way, it needs a plain state dict.
- A custom checkpoint has to fit MobileNetV3-Small or ShuffleNetV2-x1.0 with the same four-class head (a single linear layer, except MN-Deg, which has dropout in front of it) and the same 224px input. It can't load a different network such as EfficientNet, which would need a new architecture added to `model_utils.py`.

## Technical requirements

This is a web app, so no mobile SDK or APK is involved. To run it locally you need:

- Python 3.10 or newer, because the backend uses `X | None` type hints, and Node 20 or newer.
- Backend: FastAPI 0.111 or newer, Uvicorn 0.29 or newer, PyTorch 2.2 or newer (the CPU build), torchvision 0.17 or newer, timm 0.9 or newer, Pillow 10.3 or newer, Pydantic 2.7 or newer and python-multipart. The tests add pytest (`requirements-dev.txt`).
- Frontend: React 19, Vite 8, Tailwind CSS 4 and lucide-react.
- Hardware: no GPU. All four models run on CPU.

To retrain the models you also need Google Colab with a GPU (the saved run used PyTorch 2.11.0 with CUDA 13.0), plus scikit-learn, pandas, seaborn and matplotlib, and the two datasets described under Data.

## Data

- SICAPv2: Silva-Rodríguez, J. (2020, October 22). *SICAPv2 - Prostate whole slide images with Gleason grades annotations* (Version 2) [Data set]. Mendeley Data. https://doi.org/10.17632/9xxm58dvs3.2 (CC BY 4.0). Prostate biopsy patches with Gleason annotations, used for training and validation.
- Zurich TMA: Arvaniti, E., Fricker, K., Moret, M., Rupp, N., Hermanns, T., Fankhauser, C., Wey, N., Wild, P., Rüschoff, J. H., & Claassen, M. (2018, August 7). *Replication data for: Automated Gleason grading of prostate cancer tissue microarrays via deep learning* (Version 1.0) [Data set]. Harvard Dataverse. https://doi.org/10.7910/DVN/OCYCMP (CC0 1.0). Prostate tissue microarray patches, used only as an external test set.

Neither dataset is included here. Download them from their original sources and follow their licenses.

## License

The source code is released under the [MIT License](LICENSE). That licence covers the code only. The datasets, the sample patches in `app/frontend/public/samples/` and the trained checkpoints (which were trained on SICAPv2) are subject to the terms of their original sources.

## References

- Bray, F., Laversanne, M., Sung, H., Ferlay, J., Siegel, R. L., Soerjomataram, I., & Jemal, A. (2024). Global cancer statistics 2022: GLOBOCAN estimates of incidence and mortality worldwide for 36 cancers in 185 countries. CA: A Cancer Journal for Clinicians, 74(3), 229-263.
- Chen, Y., Janowczyk, A., & Madabhushi, A. (2020). Quantitative assessment of the effects of compression on deep learning in digital pathology image analysis. JCO Clinical Cancer Informatics, 4, 221-233.
- Doyle, S., Monaco, J., Madabhushi, A., Lindholm, S., Ljung, P., Ladic, L., Tomaszewski, J., & Feldman, M. (2010). Evaluation of effects of JPEG2000 compression on a computer-aided detection system for prostate cancer on digitized histopathology. 2010 IEEE International Symposium on Biomedical Imaging: From Nano to Macro (pp. 1313-1316). https://doi.org/10.1109/ISBI.2010.5490238
- Ji, H., Yook, M., Jung, C. K., & Choi, I. Y. (2026). Evaluating JPEG2000 compression effects on prediction accuracy and storage efficiency in lung cancer whole-slide images: A deep learning-based analysis. Diagnostic Pathology, 21(1), Article 90. https://doi.org/10.1186/s13000-026-01830-7
- Ma, N., Zhang, X., Zheng, H.-T., & Sun, J. (2018). ShuffleNet V2: Practical guidelines for efficient CNN architecture design. In Computer Vision - ECCV 2018 (pp. 122-138). Springer. https://doi.org/10.1007/978-3-030-01264-9_8
- Manirakiza, F., Niyoyita, J. P., Habanabakize, T., Ndagijimana, E., Surwumwe, J. B., & Rugwizangoga, B. (2023). The use of Vsee videoconferencing for live telepathology in Rwanda, a potential solution for resource-limited area. Digital Health, 9, 20552076231159184. https://doi.org/10.1177/20552076231159184
- McHugh, K. (2020). A trainee abroad: One cytopathology fellow's experience at a teaching hospital in Rwanda. Lablogatory.
- Mpunga, T., Tapela, N., Hedt-Gauthier, B. L., et al. (2016). Implementation and validation of telepathology triage at cancer referral center in rural Rwanda. Journal of Global Oncology, 2(2), 76-82.
- Nzeyimana, I., Nyirimodoka, A., Ngendahayo, E., Bonane, A., Muhawenimana, E., Umurangwa, F., Gasana, A., Sibomana, A. M., Teplitsky, S., Rusatira, C., Rickard, J., Hategekimana, T., & Rwamasirabo, E. (2021). Diagnosis of advanced prostate cancer at the community level in Rwanda. International Urology and Nephrology, 53(10), 1977-1985. https://doi.org/10.1007/s11255-021-02921-8
- Rebbeck, T. R., Devesa, S. S., Chang, B.-L., Bunker, C. H., Cheng, I., Cooney, K., Eeles, R., Fernandez, P., Giri, V. N., Gueye, S. M., Haiman, C. A., Henderson, B. E., Heyns, C. F., Hu, J. J., Ingles, S. A., Isaacs, W., Jalloh, M., John, E. M., Kibel, A. S., . . . Zeigler-Johnson, C. M. (2013). Global patterns of prostate cancer incidence, aggressiveness, and mortality in men of African descent. Prostate Cancer, 2013, Article 560857. https://doi.org/10.1155/2013/560857
- Silva-Rodriguez, J., Colomer, A., Sales, M. A., Molina, R., & Naranjo, V. (2020). Going deeper through the Gleason scoring scale: An automatic end-to-end system for histology prostate grading and cribriform pattern detection. Computer Methods and Programs in Biomedicine, 195, 105637.
- Zhang, Y., Sun, Y., Li, H., Zheng, S., Zhu, C., & Yang, L. (2022). Benchmarking the robustness of deep neural networks to common corruptions in digital pathology. In Medical Image Computing and Computer Assisted Intervention - MICCAI 2022 (pp. 242-252). Springer. https://doi.org/10.1007/978-3-031-16434-7_24
