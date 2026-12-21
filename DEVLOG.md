# Development Log — Tokenwise

## Project Overview

Tokenwise is an LLM Cost Analyzer designed to help users estimate AI model costs, compare model options, and understand potential savings based on workload requirements.

## Development Progress

### 1. Project Setup
- Set up the application using Next.js, React, and TypeScript.
- Configured Tailwind CSS for the user interface.
- Organized the application into reusable components and modules.

### 2. Workload Analyzer
- Developed the workload analysis functionality.
- Added workload validation and parsing.
- Implemented model catalogue data for supported providers.
- Added cost estimation and model comparison logic.

### 3. AI Intake
- Developed an AI-assisted intake flow to help users describe their workload.
- Added parsing and validation safeguards.

### 4. Reports and Persistence
- Implemented report generation.
- Added report sharing functionality.
- Integrated Neon Serverless Postgres for persistence.
- Integrated Resend for report email delivery.

### 5. Testing and Quality Checks
- Ran the Vitest test suite: 13 test files and 234 tests passed.
- Ran TypeScript type checking successfully.
- Ran lint successfully.
- Ran the production build successfully.

### 6. Pricing Catalogue and Documentation
- Updated model catalogue information and pricing documentation.
- Documented pricing sources, assumptions, and unverified values.
- Kept unsupported pricing claims out of the application where source information was uncertain.
- Updated `PRICING_SOURCES.md` and `MODEL_TIERS.md`.

### 7. Deployment and Submission Preparation
- Deployed the application using Vercel.
- Connected the GitHub repository.
- Added application screenshots and project links to the README.
- Updated documentation and pushed the latest changes to GitHub.

## Important Project Links

- Live Application: https://tokenwise-blond.vercel.app/
- GitHub Repository: https://github.com/hyrah-8/tokenwise
- Demo Video: https://youtu.be/gbHkSpdFRKE

## Final Notes

This log records the main development milestones and quality checks completed during the project. Pricing assumptions and known limitations are documented separately in `PRICING_SOURCES.md` and `MODEL_TIERS.md`.