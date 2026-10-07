import { useState, useMemo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import type {
  ProjectFile,
  ProjectFolder,
  FileLink,
  FileSortKey,
  FileColKey,
  FilesViewMode,
} from "../types";
import { ALL_FILE_COLS, DEFAULT_HIDDEN_COLS, FILE_TYPE_LABELS } from "../types";
import { displayFileName } from "@/lib/fileDisplayName";

// ---------------------------------------------------------------------------
// Return type
// ---------------------------------------------------------------------------

export interface FilesViewResult {
  // View mode
  viewMode: FilesViewMode;
  changeViewMode: (mode: FilesViewMode) => void;

  // Sort
  fileSortKey: FileSortKey | null;
  fileSortDir: "asc" | "desc";
  toggleFileSort: (key: FileSortKey) => void;

  // Search & filter
  fileSearch: string;
  setFileSearch: (q: string) => void;
  categoryFilter: string | null;
  missingAmountFilter: string | null;
  handleCategoryFilter: (category: string | null) => void;
  handleMissingAmountFilter: (category: string) => void;
  clearCategoryFilter: () => void;

  // Columns
  hiddenFileCols: Set<FileColKey>;
  visibleFileCols: FileColKey[];
  setHiddenFileCols: React.Dispatch<React.SetStateAction<Set<FileColKey>>>;
  fileColLabels: Record<FileColKey, string>;

  // Compact mode
  compactRows: boolean;
  toggleCompact: () => void;

  // Batch selection
  selectedFiles: Set<string>;
  setSelectedFiles: React.Dispatch<React.SetStateAction<Set<string>>>;
  toggleFileSelection: (path: string) => void;
  toggleSelectAll: () => void;

  // Category overrides
  categoryOverrides: Record<string, string>;
  setCategoryOverride: (path: string, label: string) => void;
  clearCategoryOverride: (path: string) => void;
  customCategories: string[];
  setCustomCategories: React.Dispatch<React.SetStateAction<string[]>>;
  guessCategory: (file: ProjectFile) => string;
  getCategoryForPath: (path: string) => string;

  // Derived lists
  filteredFolders: ProjectFolder[];
  filteredFiles: ProjectFile[];
  sortedFiles: ProjectFile[];
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useFilesView(
  files: ProjectFile[],
  folders: ProjectFolder[],
  allProjectFiles: ProjectFile[],
  fileLinksMap: Map<string, FileLink[]>,
  getFileLinksForPath: (path: string) => FileLink[],
): FilesViewResult {
  const { t } = useTranslation();

  // ---- View mode ----
  const [viewMode, setViewMode] = useState<FilesViewMode>(() => {
    // "grid" was a third mode until pictures started showing as thumbnails
    // inside their folder; a browser that remembers it lands in folders.
    return localStorage.getItem("files_view_mode") === "flat" ? "flat" : "folder";
  });
  const changeViewMode = useCallback((mode: FilesViewMode) => {
    setViewMode(mode);
    localStorage.setItem("files_view_mode", mode);
  }, []);

  // ---- Sort ----
  const [fileSortKey, setFileSortKey] = useState<FileSortKey | null>(null);
  const [fileSortDir, setFileSortDir] = useState<"asc" | "desc">("asc");
  const toggleFileSort = useCallback((key: FileSortKey) => {
    setFileSortKey((prev) => {
      if (prev === key) {
        setFileSortDir((d) => (d === "asc" ? "desc" : "asc"));
        return prev;
      }
      setFileSortDir("asc");
      return key;
    });
  }, []);

  // ---- Search & filter ----
  const [fileSearch, setFileSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [missingAmountFilter, setMissingAmountFilter] = useState<string | null>(null);

  // A filter narrows the list in place. It used to throw the person into the
  // flat view and offer a chip back; the grouped list filters just as well.
  const handleCategoryFilter = useCallback((category: string | null) => {
    setCategoryFilter(category);
    setMissingAmountFilter(null);
  }, []);

  const handleMissingAmountFilter = useCallback((category: string) => {
    setCategoryFilter(category);
    setMissingAmountFilter(category);
  }, []);

  const clearCategoryFilter = useCallback(() => {
    setCategoryFilter(null);
    setMissingAmountFilter(null);
  }, []);

  // ---- Columns ----
  const [hiddenFileCols, setHiddenFileCols] = useState<Set<FileColKey>>(() => {
    try {
      const saved = localStorage.getItem("files_hidden_cols");
      return saved
        ? new Set(JSON.parse(saved) as FileColKey[])
        : new Set<FileColKey>(DEFAULT_HIDDEN_COLS);
    } catch {
      return new Set<FileColKey>(DEFAULT_HIDDEN_COLS);
    }
  });
  const visibleFileCols = ALL_FILE_COLS.filter((k) => !hiddenFileCols.has(k));

  const fileColLabels: Record<FileColKey, string> = useMemo(
    () => ({
      category: t("files.category", "Kategori"),
      task: t("common.task", "Arbete"),
      purchase: t("nav.purchases", "Inköp"),
      room: t("common.room", "Rum"),
      invoiceDate: t("files.invoiceDate", "Fakturadatum"),
      invoiceAmount: t("files.invoiceAmount", "Belopp"),
      rotAmount: t("files.rotAmount", "ROT-avdrag"),
      vendor: t("files.vendor", "Leverantör"),
      summary: t("files.aiSummary", "AI-sammanfattning"),
      type: t("budget.type", "Typ"),
      size: t("files.size", "Storlek"),
      uploaded: t("files.uploaded", "Uppladdad"),
    }),
    [t],
  );

  // ---- Compact mode ----
  const [compactRows, setCompactRows] = useState(
    () => localStorage.getItem("files_compact") === "true",
  );
  const toggleCompact = useCallback(() => {
    setCompactRows((prev) => {
      const next = !prev;
      localStorage.setItem("files_compact", String(next));
      return next;
    });
  }, []);

  // ---- Batch selection ----
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const toggleFileSelection = useCallback((path: string) => {
    setSelectedFiles((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  // ---- Category overrides ----
  const [categoryOverrides, setCategoryOverrides] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem("files_cat_overrides") || "{}");
    } catch {
      return {};
    }
  });
  // Legacy and fallback: the category used to be stored only here, per
  // browser. The tab copies these into the database and drops each key it
  // saved; a write the database refuses lands here instead of nowhere.
  const setCategoryOverride = useCallback((path: string, label: string) => {
    setCategoryOverrides((prev) => {
      const next = { ...prev, [path]: label };
      try {
        localStorage.setItem("files_cat_overrides", JSON.stringify(next));
      } catch {
        // Nowhere left to keep it; the toast already said it was not saved.
      }
      return next;
    });
  }, []);
  const clearCategoryOverride = useCallback((path: string) => {
    setCategoryOverrides((prev) => {
      if (!(path in prev)) return prev;
      const next = { ...prev };
      delete next[path];
      try {
        localStorage.setItem("files_cat_overrides", JSON.stringify(next));
      } catch {
        // The database copy is the truth now; a stale key only re-migrates.
      }
      return next;
    });
  }, []);
  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("files_custom_cats") || "[]");
    } catch {
      return [];
    }
  });

  // ---- Category helpers ----
  // The database type first (set by a person or by Smart tolk), then the
  // folder the file sits in, then words in its name.
  const categoryFromLinksOrPath = useCallback(
    (path: string): string => {
      for (const link of getFileLinksForPath(path)) {
        const label = FILE_TYPE_LABELS[link.file_type];
        if (label) return label;
      }
      const p = path.toLowerCase();
      if (p.includes("/offerter/") || p.includes("offert")) return "Offert";
      if (p.includes("/fakturor/") || p.includes("faktura") || p.includes("invoice")) return "Faktura";
      if (p.includes("/kvitton/") || p.includes("kvitto") || p.includes("receipt")) return "Kvitto";
      if (p.includes("/följesedlar/")) return "Följesedel";
      if (p.includes("/ritningar/") || p.includes("ritning") || p.includes("floor-plan")) return "Ritning";
      if (p.includes("/kontrakt/") || p.includes("kontrakt") || p.includes("contract")) return "Kontrakt";
      if (p.includes("/specifikationer/")) return "Specifikation";
      if (p.includes("/besiktning/")) return "Besiktningsprotokoll";
      if (p.includes("/intyg/")) return "Intyg";
      if (p.includes("/tillstånd/")) return "Tillstånd";
      return "";
    },
    [getFileLinksForPath],
  );

  const guessCategory = useCallback(
    (file: ProjectFile): string => categoryFromLinksOrPath(file.path),
    [categoryFromLinksOrPath],
  );

  const getCategoryForPath = useCallback(
    (path: string): string => categoryOverrides[path] || categoryFromLinksOrPath(path),
    [categoryOverrides, categoryFromLinksOrPath],
  );

  // ---- Filtered lists ----
  const searchQ = fileSearch.toLowerCase().trim();

  const filteredFolders = useMemo(
    () =>
      searchQ || categoryFilter
        ? folders.filter((f) => !categoryFilter && f.name.toLowerCase().includes(searchQ))
        : folders,
    [folders, searchQ, categoryFilter],
  );

  // Both modes list the whole project: the grouped one cuts it by folder.
  const fileSource = allProjectFiles;

  const filteredFiles = useMemo(() => {
    let result = fileSource;

    if (categoryFilter) {
      result = result.filter((f) => {
        const cat = categoryOverrides[f.path] || guessCategory(f);
        if (categoryFilter === "__unclassified__") return !cat;
        return cat === categoryFilter;
      });
      if (missingAmountFilter) {
        result = result.filter((f) => {
          const links = getFileLinksForPath(f.path);
          return !links.some((l) => l.invoice_amount != null);
        });
      }
    }

    if (searchQ) {
      result = result.filter((f) => {
        if (f.name.toLowerCase().includes(searchQ)) return true;
        if (displayFileName(f.name).toLowerCase().includes(searchQ)) return true;
        const cat = (categoryOverrides[f.path] || guessCategory(f)).toLowerCase();
        if (cat.includes(searchQ)) return true;
        const links = getFileLinksForPath(f.path);
        return links.some(
          (l) =>
            l.task_name?.toLowerCase().includes(searchQ) ||
            l.material_name?.toLowerCase().includes(searchQ) ||
            l.room_name?.toLowerCase().includes(searchQ),
        );
      });
    }

    return result;
  }, [fileSource, categoryFilter, missingAmountFilter, searchQ, categoryOverrides, guessCategory, getFileLinksForPath]);

  // ---- Sorted files ----
  // Amounts compare as numbers (as strings, 9 340 sorted above 39 234) and an
  // empty value always sinks to the bottom, whichever way the column points.
  const sortedFiles = useMemo(() => {
    if (!fileSortKey) return filteredFiles;
    const linkField: Partial<Record<FileSortKey, keyof FileLink>> = {
      task: "task_name",
      purchase: "material_name",
      room: "room_name",
      vendor: "vendor_name",
      summary: "ai_summary",
      invoiceDate: "invoice_date",
      invoiceAmount: "invoice_amount",
      rotAmount: "rot_amount",
    };
    const valueOf = (f: ProjectFile): string | number | null => {
      switch (fileSortKey) {
        case "name":
          return displayFileName(f.name).toLowerCase();
        case "category":
          return (categoryOverrides[f.path] || guessCategory(f)).toLowerCase() || null;
        case "type":
          return (f.type || "").toLowerCase() || null;
        case "size":
          return f.size || 0;
        case "uploaded":
          return f.uploaded_at || null;
        default: {
          const field = linkField[fileSortKey];
          const raw = field ? (fileLinksMap.get(f.path) || [])[0]?.[field] : null;
          if (raw === null || raw === undefined || raw === "") return null;
          return typeof raw === "number" ? raw : String(raw).toLowerCase();
        }
      }
    };
    return [...filteredFiles].sort((a, b) => {
      const aVal = valueOf(a);
      const bVal = valueOf(b);
      if (aVal === null && bVal === null) return 0;
      if (aVal === null) return 1;
      if (bVal === null) return -1;
      const cmp =
        typeof aVal === "number" && typeof bVal === "number"
          ? aVal - bVal
          : String(aVal).localeCompare(String(bVal), "sv");
      return fileSortDir === "asc" ? cmp : -cmp;
    });
  }, [filteredFiles, fileSortKey, fileSortDir, categoryOverrides, guessCategory, fileLinksMap]);

  // ---- toggleSelectAll needs filteredFiles ----
  const toggleSelectAll = useCallback(() => {
    setSelectedFiles((prev) => {
      if (prev.size === filteredFiles.length) return new Set();
      return new Set(filteredFiles.map((f) => f.path));
    });
  }, [filteredFiles]);

  return {
    viewMode,
    changeViewMode,
    fileSortKey,
    fileSortDir,
    toggleFileSort,
    fileSearch,
    setFileSearch,
    categoryFilter,
    missingAmountFilter,
    handleCategoryFilter,
    handleMissingAmountFilter,
    clearCategoryFilter,
    hiddenFileCols,
    visibleFileCols,
    fileColLabels,
    compactRows,
    toggleCompact,
    selectedFiles,
    toggleFileSelection,
    toggleSelectAll,
    categoryOverrides,
    setCategoryOverride,
    clearCategoryOverride,
    customCategories,
    setCustomCategories,
    guessCategory,
    getCategoryForPath,
    filteredFolders,
    filteredFiles,
    sortedFiles,
    setSelectedFiles,
    setHiddenFileCols,
  };
}
