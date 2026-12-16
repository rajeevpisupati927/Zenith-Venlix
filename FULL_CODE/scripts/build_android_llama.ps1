param(
    [string]$Abi = "arm64-v8a",
    [string]$Platform = "android-26"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$AndroidDir = Join-Path $RepoRoot "FULL_CODE\frontend\android"
$CppDir = Join-Path $AndroidDir "app\src\main\cpp"
$LlamaSrcDir = Join-Path $AndroidDir "llama-cpp-src"

if (!(Test-Path (Join-Path $LlamaSrcDir "CMakeLists.txt"))) {
    throw "Missing llama.cpp checkout at $LlamaSrcDir"
}

$Sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
$Ndk = Join-Path $Sdk "ndk\27.0.12077973"
if (!(Test-Path $Ndk)) {
    $Ndk = Get-ChildItem (Join-Path $Sdk "ndk") | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
}
$CmakeBin = Join-Path $Sdk "cmake\3.22.1\bin"
$CmakeExe = Join-Path $CmakeBin "cmake.exe"
$NinjaExe = Join-Path $CmakeBin "ninja.exe"
$Toolchain = Join-Path $Ndk "build\cmake\android.toolchain.cmake"

$BuildDir = Join-Path $AndroidDir "app\.cxx\llama-$Abi"
$OutDir = Join-Path $AndroidDir "app\src\main\jniLibs\$Abi"
New-Item -ItemType Directory -Force -Path $BuildDir, $OutDir | Out-Null

& $CmakeExe `
    -S $CppDir `
    -B $BuildDir `
    -G Ninja `
    "-DCMAKE_MAKE_PROGRAM=$NinjaExe" `
    "-DCMAKE_TOOLCHAIN_FILE=$Toolchain" `
    "-DANDROID_ABI=$Abi" `
    "-DANDROID_PLATFORM=$Platform" `
    "-DANDROID_STL=c++_static" `
    "-DCMAKE_BUILD_TYPE=Release" `
    "-DLLAMA_CPP_DIR=$LlamaSrcDir" `
    "-DCMAKE_LIBRARY_OUTPUT_DIRECTORY=$OutDir"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

& $CmakeExe --build $BuildDir --target swasthya_llama --parallel 4
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$OutSo = Join-Path $OutDir "libswasthya_llama.so"
$StripExe = Join-Path $Ndk "toolchains\llvm\prebuilt\windows-x86_64\bin\llvm-strip.exe"
if (Test-Path $StripExe) {
    & $StripExe --strip-unneeded $OutSo
}

Get-Item $OutSo | Select-Object FullName, @{N="MB";E={[math]::Round($_.Length/1MB,2)}}
