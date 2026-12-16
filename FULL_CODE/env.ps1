# Run once per new PowerShell window, from the project root:  . .\FULL_CODE\env.ps1
.\.venv\Scripts\Activate.ps1
$env:PYTHONUTF8 = "1"                # UTF-8 for Hindi/Devanagari text on Windows
$env:HF_HUB_OFFLINE = "1"            # never contact Hugging Face
$env:TRANSFORMERS_OFFLINE = "1"
$env:HF_HUB_DISABLE_TELEMETRY = "1"
Write-Host "H5 environment ready: $(python --version)"
