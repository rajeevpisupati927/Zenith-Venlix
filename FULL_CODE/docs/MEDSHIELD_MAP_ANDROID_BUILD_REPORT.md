# MedShield — Map Android Build Report

**Date:** 2026-12-18

## 1. Original Protected APK Backup
- **Original SHA-256:** `0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB`
- **Backup Path (Outside Repo):** `C:\Users\VIDWAN\Documents\Zenith-venlix-apk-backup-20261218\app-debug.apk`
- **Backup SHA-256:** `0A7ED29C706CF257B031A7FB0320A1D191B0BEC39F3FE682ED2E644A3DFAA2FB` (`MATCH=True`)

## 2. Capacitor Sync & Gradle Build
- **Capacitor Sync (`npm run cap:sync`):** `exit 0` (`0.293s`); verified `android/app/src/main/assets/public/assets/index-2QZJxDsu.js` contains the updated map bundle.
- **Gradle Build (`.\gradlew.bat assembleDebug`):** `BUILD SUCCESSFUL in 38s` (`293 actionable tasks: 3 executed, 290 up-to-date`, `exit 0`).
- **New APK Artifact Path:** `C:\Users\VIDWAN\Documents\Zenith-venlix-apk-map-ux-20261218\app-debug-map-ux.apk`
- **New APK Size:** `1,206,875,689` bytes
- **New APK SHA-256:** `348F362CEBB62D7EB79204941DC2655478B80840207FC17AD0170B02545D41B8`
- **Protected Configs:** Application ID (`org.chandrapuri.swasthyasaathi`), signing config, permissions, SQLite schema, AI/RAG, VIS, and sync contracts untouched.
