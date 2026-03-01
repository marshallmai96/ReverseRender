# Business Requirements Document (BRD)

## 1. Project Overview

### 1.1 Project Name

Antigravity AI Image Prompt Web App

### 1.2 Purpose

Build a modern web application (Yellow theme, Lexend font) that enables users to:

1. Upload an image and analyze it using an AI model (Gemini or GPT) with a predefined master prompt.
2. Parse and validate AI JSON output (7 required elements).
3. Display structured outputs into 7 UI blocks.
4. Generate new AI images based on selected prompts, optional deconstructive report, and optional reference image.
5. Store generated images locally (phase 1).

### 1.3 Target Users

* Internal team (e.g., growth, analytics, creative teams).
* AI prompt engineers and designers.

---

## 2. Product Scope

### 2.1 In Scope

* Image upload
* AI integration (Google Gemini / OpenAI GPT)
* Model switch option
* Master prompt loaded from .md files
* JSON validation (7 required elements)
* Structured UI blocks
* Secondary image generation flow
* Local image storage

### 2.2 Out of Scope (Phase 1)

* User authentication
* Cloud storage (S3, GCS)
* Multi-user collaboration
* Production deployment scaling

---

## 3. Functional Requirements

# FUNCTION 1 – IMAGE ANALYSIS FLOW

## 3.1 Upload Image

* User can upload image (JPG, PNG, WEBP).
* Max file size configurable.
* Preview displayed after upload.

## 3.2 Master Prompt (Analysis)

* Stored in local file: /prompts/master_analysis.md
* Loaded server-side.
* Combined with uploaded image.

## 3.3 AI Integration

* Supported providers:

  * Google Gemini
  * OpenAI GPT

* Model selector dropdown:

  * Example:

    * gemini-1.5-pro
    * gemini-1.5-flash
    * gpt-4o
    * gpt-4.1

* API key stored in .env:

  * GEMINI_API_KEY=
  * OPENAI_API_KEY=

* System sends:

  * Image
  * Master prompt

## 3.4 AI Response Handling

Expected response format:
JSON object with EXACTLY 7 elements:

{
"deconstructive_report": "...",
"reconstructive_prompt": "...",
"creative_prompt_3": "...",
"creative_prompt_4": "...",
"creative_prompt_5": "...",
"creative_prompt_6": "...",
"creative_prompt_7": "..."
}

### 3.4.1 JSON Validation Rules

* Must be valid JSON
* Must contain 7 keys
* Must not contain extra keys
* Must not be null or empty

### 3.4.2 Error Handling

System must handle:

* AI returning markdown code block ```json
* Regex formatting issues
* Trailing commas
* Escaped quotes errors
* Partial JSON

If parsing fails:

* Attempt auto-clean:

  * Strip code blocks
  * Remove backticks
  * Remove trailing commas
  * Try JSON.parse again

If still fails:

* Display error message
* Show raw AI response

---

# FUNCTION 2 – DISPLAY & IMAGE GENERATION FLOW

## 4. UI Layout Requirements

### 4.1 UI Theme

* Primary Color: Yellow (#FFC107 or similar modern yellow)
* Modern minimal design
* Font: Lexend (Google Font)
* Rounded card layout
* Soft shadow blocks
* Responsive layout

### 4.2 Output Blocks (7 Blocks)

Display AI response in 7 separate blocks:

1. Deconstructive Report
2. Re-constructive Prompt
3. Creative Prompt No.3
4. Creative Prompt No.4
5. Creative Prompt No.5
6. Creative Prompt No.6
7. Creative Prompt No.7

Each block:

* Copy button
* Click to generate button
* Editable text area (optional enhancement)

---

## 4.3 Additional Controls

### 4.3.1 Checkbox

Next to Re-constructive Prompt block:
☐ Used Deconstructive Report

If checked:

* Deconstructive report will be appended to generation prompt

### 4.3.2 Reference Image Upload

* Optional secondary image upload
* Preview display
* Used only if provided

### 4.3.3 Generate Button

Global "Generate" button

* Uses second master prompt file:
  /prompts/master_generate.md

Generation prompt construction logic:

IF checkbox checked:
Include deconstructive report

IF reference image exists:
Include reference image

Always include selected prompt block

---

## 5. Image Generation Models

User selectable image model dropdown:

* nano banana
* nano banana pro
* grok image

System should map model name to correct API endpoint.

---

## 6. Image Output Handling

After generation:

* Display image preview
* Save locally:
  /generated_images/
  File naming:
  timestamp_model_promptid.png

Store metadata (optional JSON file):

* Original image name
* Model used
* Prompt used
* Timestamp

---

## 7. Non-Functional Requirements

### 7.1 Performance

* AI response timeout: 120 seconds
* Loading spinner during processing

### 7.2 Security

* API keys stored in .env only
* No key exposed to frontend
* Backend proxy required

### 7.3 Error Logging

* Log:

  * Raw AI response
  * Cleaned response
  * Parsing error

---

## 8. Suggested Technical Stack

Frontend:

* Next.js (App Router)
* TailwindCSS
* Lexend Google Font

Backend:

* Node.js API routes
* Multer for image upload
* dotenv for env

AI SDK:

* OpenAI SDK
* Google Generative AI SDK

Local Storage:

* Node fs module

---

## 9. Folder Structure

/project
/prompts
master_analysis.md
master_generate.md
/generated_images
/logs
/pages or /app
/api
.env

---

## 10. Acceptance Criteria

* Upload image works
* AI returns valid JSON with 7 elements
* System auto-cleans malformed JSON
* 7 blocks display correctly
* Checkbox logic works
* Reference image optional works
* Image generation works
* Generated image saved locally
* Model switch works

---

## 11. Future Enhancements

* Cloud storage
* User login
* Prompt versioning
* History view
* Rate limit handling

---

END OF BRD