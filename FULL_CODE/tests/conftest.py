# Preload faiss before numpy/pandas on Windows to prevent OpenMP/DLL init collisions (0xc0000008).
import faiss  # noqa: F401
