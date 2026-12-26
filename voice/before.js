// The model files are already on disk, so stop the speech library keeping a second copy
delete globalThis.caches;
