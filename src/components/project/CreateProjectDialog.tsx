/**
 * CreateProjectDialog — extracted from Projects.tsx.
 * Multi-step project creation: choose method → fill details → create.
 * Supports: manual, upload (AI extraction), plan renovation, send to client.
 */

import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { analytics, AnalyticsEvents, ProjectCreationMethod } from "@/lib/analytics";
import { linkNewProjectToProperty, assignProjectToProperty } from "@/services/propertyService";
import { PropertyPicker } from "@/components/project/PropertyPicker";
import { SimilarAddressHint } from "@/components/property/SimilarAddressHint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Plus,
  ChevronRight,
  ChevronLeft,
  Upload,
  FileText,
  X,
  Loader2,
  Sparkles,
  Mail,
} from "lucide-react";
import {
  saveGuestProject,
  saveGuestRoom,
  saveGuestTask,
  canCreateGuestProject,
} from "@/services/guestStorageService";
import { GUEST_MAX_PROJECTS } from "@/types/guest.types";
import { explainNeedsAccount } from '@/lib/needsAccount';

interface CreateProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isGuest: boolean;
  isContractor: boolean;
  refreshStorageUsage?: () => void;
  onOpenAIImport: () => void;
  onOpenIntake: () => void;
}

export function CreateProjectDialog({
  open,
  onOpenChange,
  isGuest,
  isContractor,
  refreshStorageUsage,
  onOpenAIImport,
  onOpenIntake,
}: CreateProjectDialogProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t } = useTranslation();

  // Form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [city, setCity] = useState("");
  // Address (property) this project belongs to. null = create a new address —
  // the default, which reproduces the previous free-text-only behaviour.
  const [propertyId, setPropertyId] = useState<string | null>(null);
  const [projectType, setProjectType] = useState("");
  const [startDate, setStartDate] = useState("");
  const [finishDate, setFinishDate] = useState("");
  const [budget, setBudget] = useState("");
  const [step, setStep] = useState(1);
  const [method, setMethod] = useState<"choose" | "upload" | "manual">("choose");
  const [creating, setCreating] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [extracting, setExtracting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const quoteFileInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setStep(1);
    setMethod("choose");
    setName("");
    setDescription("");
    setAddress("");
    setPostalCode("");
    setCity("");
    setProjectType("");
    setStartDate("");
    setFinishDate("");
    setBudget("");
    setUploadedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    if (!nextOpen) resetForm();
  };

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      if (isGuest) {
        if (!canCreateGuestProject()) {
          toast({ title: t("common.error"), description: t("guest.projectLimit", "Guest mode is limited to {{max}} projects.", { max: GUEST_MAX_PROJECTS }), variant: "destructive" });
          setCreating(false);
          return;
        }
        const guestProject = saveGuestProject({
          name, description: description || null, status: "planning",
          address: address || null, postal_code: postalCode || null, city: city || null,
          project_type: projectType || null, start_date: startDate || null,
          finish_goal_date: finishDate || null, total_budget: budget ? Number(budget) : null,
        });
        if (!guestProject) throw new Error("Failed to save guest project");
        toast({ title: t("projects.projectCreated"), description: t("projects.projectCreatedDescription") });
        handleOpenChange(false);
        refreshStorageUsage?.();
        navigate(`/projects/${guestProject.id}`);
        return;
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        explainNeedsAccount();
        return;
      }
      const { data: profile } = await supabase.from("profiles").select("id, onboarding_user_type").eq("user_id", user.id).single();
      if (!profile) throw new Error("Profile not found");

      const { data, error } = await supabase.from("projects").insert({
        name, description: description || null, owner_id: profile.id,
        address: address || null, postal_code: postalCode || null, city: city || null,
        project_type: projectType || null, start_date: startDate || null,
      }).select().single();
      if (error) throw error;

      // Link to its address. Best effort: an unlinked project is a normal state
      // the user can fix from project settings, never a reason to fail creation.
      if (propertyId) {
        await assignProjectToProperty(data.id, propertyId);
      } else {
        await linkNewProjectToProperty(data.id, {
          ownerProfileId: profile.id,
          address, postalCode, city,
          fallbackName: name,
        });
      }

      // Initial budget entered at creation = homeowner's private cap (RLS owner-only).
      // ROLE-GATED: private_budget_cap is a HOMEOWNER concept — the ceiling she
      // doesn't want to cross, which drives the private ÄTA warning before she
      // accepts a quote. A builder's budget is the contract value, and writing a
      // private cap for him made the app warn about "your private budget" on his
      // own quote. The number still lands on projects.total_budget either way,
      // so nothing is lost for a builder — it just stops meaning the wrong thing.
      // Role signal is onboarding_user_type only (never is_professional).
      if (budget && profile.onboarding_user_type === "homeowner") {
        await supabase.from("project_private_budget").insert({
          project_id: data.id,
          private_budget_cap: Number(budget),
        });
      }

      analytics.capture(AnalyticsEvents.PROJECT_CREATED, {
        creation_method: ProjectCreationMethod.MANUAL,
        has_description: Boolean(description), has_address: Boolean(address),
        has_budget: Boolean(budget), has_start_date: Boolean(startDate),
        project_type: projectType || "none",
      });

      toast({ title: t("projects.projectCreated"), description: t("projects.projectCreatedDescription") });
      handleOpenChange(false);
      navigate(`/projects/${data.id}`);
    } catch (error: unknown) {
      toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  const handleQuickPlan = async () => {
    if (isGuest) {
      if (!canCreateGuestProject()) {
        toast({ title: t("common.error"), description: t("guest.projectLimit", "Guest mode is limited to {{max}} projects.", { max: GUEST_MAX_PROJECTS }), variant: "destructive" });
        return;
      }
      const guestProject = saveGuestProject({
        name: t("projects.defaultProjectName", "My renovation"),
        description: null, status: "planning", address: null, postal_code: null,
        city: null, project_type: null, start_date: null, finish_goal_date: null, total_budget: null,
      });
      if (guestProject) {
        handleOpenChange(false);
        refreshStorageUsage?.();
        navigate(`/projects/${guestProject.id}?tab=planning`);
      }
    } else {
      setCreating(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
        explainNeedsAccount();
        return;
      }
        const { data: profile } = await supabase.from("profiles").select("id").eq("user_id", user.id).single();
        if (!profile) throw new Error("Profile not found");
        const { data, error } = await supabase.from("projects").insert({
          name: t("projects.defaultProjectName", "My renovation"), owner_id: profile.id, status: "planning",
        }).select("id").single();
        if (error) throw error;
        await linkNewProjectToProperty(data.id, {
          ownerProfileId: profile.id,
          fallbackName: t("projects.defaultProjectName", "My renovation"),
        });
        analytics.capture(AnalyticsEvents.PROJECT_CREATED, {
          creation_method: ProjectCreationMethod.QUICK_PLAN,
        });
        handleOpenChange(false);
        navigate(`/projects/${data.id}?tab=planning`);
      } catch (err) {
        toast({ title: t("common.error"), description: (err as Error).message, variant: "destructive" });
      } finally {
        setCreating(false);
      }
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: t("common.error"), description: t("pipeline.quickQuoteFile.fileTooLarge"), variant: "destructive" });
      return;
    }
    if (isGuest) {
      return handleGuestAIUpload(file);
    }
    setUploadedFile(file);
    setExtracting(true);
    try {
      if (file.type === "text/plain") {
        const text = await file.text();
        setDescription((prev) => prev ? `${prev}\n\n${text}` : text);
        toast({ title: t("pipeline.quickQuoteFile.textExtracted") });
      } else if (file.type === "application/pdf" || file.type.startsWith("image/")) {
        const base64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string).split(",")[1]);
          reader.readAsDataURL(file);
        });
        const { data, error } = await supabase.functions.invoke("extract-document-text", {
          body: { fileBase64: base64, mimeType: file.type, fileName: file.name },
        });
        if (error) {
          toast({ title: t("pipeline.quickQuoteFile.extractionFailed"), variant: "destructive" });
        } else if (data?.text) {
          setDescription((prev) => prev ? `${prev}\n\n${data.text}` : data.text);
          if (!name.trim()) setName(file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " "));
          toast({ title: t("pipeline.quickQuoteFile.textExtracted") });
        } else {
          toast({ title: t("pipeline.quickQuoteFile.noTextFound"), variant: "destructive" });
        }
      } else {
        toast({ title: t("pipeline.quickQuoteFile.unsupportedFileType"), variant: "destructive" });
        setUploadedFile(null);
      }
    } catch {
      toast({ title: t("pipeline.quickQuoteFile.extractionFailed"), variant: "destructive" });
    } finally {
      setExtracting(false);
    }
  };

  const handleGuestAIUpload = async (file: File) => {
    setExtracting(true);
    try {
      if (!canCreateGuestProject()) {
        toast({ title: t("common.error"), description: t("guest.projectLimit", "Guest mode is limited to {{max}} projects.", { max: GUEST_MAX_PROJECTS }), variant: "destructive" });
        return;
      }
      const base64 = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(",")[1]);
        reader.readAsDataURL(file);
      });
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const response = await fetch(`${supabaseUrl}/functions/v1/process-document`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${supabaseAnonKey}`, "apikey": supabaseAnonKey },
        body: JSON.stringify({ fileBase64: base64, mimeType: file.type, fileName: file.name }),
      });
      if (!response.ok) throw new Error(`Edge function error: ${response.status}`);
      const result = await response.json();
      if (result.error) throw new Error(result.error);

      const rooms = (result.rooms || []).filter((r: { confidence: number }) => r.confidence >= 0.7);
      const tasks = (result.tasks || []).filter((t: { confidence: number }) => t.confidence >= 0.7);
      const suggestedName = result.documentSummary ? result.documentSummary.substring(0, 60) : file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");
      const guestProject = saveGuestProject({
        name: suggestedName || t("projects.defaultGuestProjectName", "My renovation"),
        description: result.documentSummary || null, status: "planning",
        address: null, postal_code: null, city: null, project_type: null,
        start_date: null, finish_goal_date: null, total_budget: null,
      });
      if (!guestProject) throw new Error("Failed to save guest project");

      const roomNameToId: Record<string, string> = {};
      for (const room of rooms) {
        const savedRoom = saveGuestRoom(guestProject.id, {
          name: room.name, room_type: null, status: "existing",
          area_sqm: room.estimatedAreaSqm || null, floor_number: null,
          notes: room.description || null, width_mm: null, height_mm: null, ceiling_height_mm: null,
        });
        if (savedRoom) roomNameToId[room.name.toLowerCase()] = savedRoom.id;
      }
      for (const task of tasks) {
        const roomId = task.roomName ? roomNameToId[task.roomName.toLowerCase()] || null : null;
        saveGuestTask(guestProject.id, {
          room_id: roomId, title: task.title, description: task.description || null,
          status: "to_do", priority: null, due_date: null,
        });
      }

      handleOpenChange(false);
      refreshStorageUsage?.();
      navigate(`/projects/${guestProject.id}`);
      toast({
        title: t("projects.aiImportSuccess", "Document analyzed"),
        description: t("projects.aiImportSuccessDesc", "{{tasks}} tasks and {{rooms}} rooms extracted", { tasks: tasks.length, rooms: rooms.length }),
      });
    } catch (err) {
      console.error("Guest AI upload error:", err);
      toast({ title: t("common.error"), description: (err as Error).message, variant: "destructive" });
    } finally {
      setExtracting(false);
    }
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className={method === "choose" ? "sm:max-w-lg" : undefined}>
        <DialogHeader>
          <DialogTitle>{t("projects.newProject")}</DialogTitle>
          <DialogDescription>
            {method === "choose"
              ? t("projects.chooseMethodDescription", "Choose how you want to create your project")
              : t("projects.createProjectDescription")}
          </DialogDescription>
        </DialogHeader>

        {/* Step 0: Choose creation method */}
        {method === "choose" && (
          <div className="flex flex-col gap-3 py-2">
            {/* Hidden quote file picker — only used by guest fast-lane.
                Auth users open AIProjectImportModal instead, which has its own file picker. */}
            <input
              ref={quoteFileInputRef}
              type="file"
              accept="application/pdf,image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = "";
                if (isGuest) handleGuestAIUpload(file);
              }}
            />

            <button
              type="button"
              onClick={() => {
                if (isGuest) {
                  quoteFileInputRef.current?.click();
                } else {
                  handleOpenChange(false);
                  setTimeout(onOpenAIImport, 150);
                }
              }}
              disabled={extracting}
              className="flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left hover:border-primary/50 hover:bg-accent/50 active:scale-[0.98] border-purple-300 bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-950/40 dark:to-purple-900/20 disabled:opacity-50"
            >
              <div className="h-12 w-12 rounded-full bg-purple-200 dark:bg-purple-800/50 flex items-center justify-center flex-shrink-0">
                {extracting ? (
                  <Loader2 className="h-6 w-6 text-purple-700 dark:text-purple-300 animate-spin" />
                ) : (
                  <Sparkles className="h-6 w-6 text-purple-700 dark:text-purple-300" />
                )}
              </div>
              <div className="flex-1">
                <p className="font-medium text-base">
                  {extracting
                    ? t("projects.methodQuoteAnalyzing", "Analyserar offert…")
                    : t("projects.methodQuote", "Ladda upp offert")}
                </p>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {t("projects.methodQuoteDesc", "AI extraherar arbeten, rum och budget från en PDF-offert")}
                </p>
              </div>
            </button>

            <button type="button" onClick={handleQuickPlan}
              className="flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left hover:border-primary/50 hover:bg-accent/50 active:scale-[0.98] border-primary/20 bg-primary/5">
              <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                <Plus className="h-6 w-6 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-medium text-base">{t("projects.methodPlanRenovation", "Plan your renovation")}</p>
                <p className="text-sm text-muted-foreground mt-0.5">{t("projects.methodPlanRenovationDesc", "Describe what you want to do — we help you structure it")}</p>
              </div>
            </button>

            {isContractor && !isGuest && (
              <button type="button" onClick={() => { handleOpenChange(false); setTimeout(onOpenIntake, 150); }}
                className="flex items-center gap-4 p-4 rounded-xl border-2 transition-all text-left hover:border-primary/50 hover:bg-accent/50 active:scale-[0.98] border-border">
                <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center flex-shrink-0">
                  <Mail className="h-6 w-6 text-muted-foreground" />
                </div>
                <div className="flex-1">
                  <p className="font-medium text-base">{t("projects.methodSendToClient", "Send to client")}</p>
                  <p className="text-sm text-muted-foreground mt-0.5">{t("projects.methodSendToClientDesc", "Send a form to your client to fill in project details")}</p>
                </div>
              </button>
            )}
          </div>
        )}

        {/* Form for upload or manual method */}
        {method !== "choose" && (
          <form onSubmit={handleCreate} className="space-y-4">
            {step === 1 ? (
              <>
                {method === "upload" && (
                  <>
                    <input ref={fileInputRef} type="file" accept=".txt,.pdf,image/*" onChange={handleFileSelect} className="hidden" />
                    {!uploadedFile && !extracting ? (
                      <div className="flex flex-col items-center justify-center py-8 space-y-4">
                        <div className="rounded-full bg-purple-100 dark:bg-purple-900/30 p-4">
                          <Sparkles className="h-8 w-8 text-purple-500" />
                        </div>
                        <div className="text-center space-y-1">
                          <p className="font-medium">{t("projects.aiImportTitle", "Upload document")}</p>
                          <p className="text-sm text-muted-foreground max-w-sm">{t("projects.aiImportHint", "Upload a quote request, description, or other document to auto-fill the form.")}</p>
                        </div>
                        <Button type="button" variant="outline" className="min-h-[44px]" onClick={() => fileInputRef.current?.click()}>
                          <Upload className="h-4 w-4 mr-2" />
                          {t("projects.selectFile", "Select file")}
                        </Button>
                        <Button type="button" variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={() => setMethod("choose")}>
                          <ChevronLeft className="h-3 w-3 mr-1" />
                          {t("projects.back")}
                        </Button>
                      </div>
                    ) : extracting ? (
                      <div className="flex flex-col items-center justify-center py-12">
                        <Loader2 className="h-10 w-10 animate-spin text-purple-500 mb-4" />
                        <p className="font-medium">{t("aiDocumentImport.analyzing", "Analyzing document...")}</p>
                        <p className="text-sm text-muted-foreground mt-1">{t("aiDocumentImport.analyzingTime", "This takes 10-30 seconds")}</p>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 p-2 rounded-md bg-muted/50 text-sm">
                          <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                          <span className="truncate flex-1">{uploadedFile?.name}</span>
                          <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setUploadedFile(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}>
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                        <FormFields name={name} setName={setName} address={address} setAddress={setAddress} postalCode={postalCode} setPostalCode={setPostalCode} city={city} setCity={setCity} description={description} setDescription={setDescription} propertyId={propertyId} setPropertyId={setPropertyId} isGuest={isGuest} t={t} />
                        <StepButtons onBack={() => setMethod("choose")} onNext={() => setStep(2)} canNext={!!name.trim()} creating={creating} t={t} />
                      </>
                    )}
                  </>
                )}
                {method === "manual" && (
                  <>
                    <FormFields name={name} setName={setName} address={address} setAddress={setAddress} postalCode={postalCode} setPostalCode={setPostalCode} city={city} setCity={setCity} description={description} setDescription={setDescription} propertyId={propertyId} setPropertyId={setPropertyId} isGuest={isGuest} t={t} />
                    <StepButtons onBack={() => setMethod("choose")} onNext={() => setStep(2)} canNext={!!name.trim()} creating={creating} t={t} />
                  </>
                )}
              </>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>{t("projects.startDate")}</Label>
                    <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("projects.goalDate", "Goal date")}</Label>
                    <Input type="date" value={finishDate} onChange={(e) => setFinishDate(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>{t("projects.totalBudget")}</Label>
                  <Input type="number" placeholder="0 kr" value={budget} onChange={(e) => setBudget(e.target.value)} />
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setStep(1)}>
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    {t("projects.back")}
                  </Button>
                  <Button type="submit" className="flex-1" disabled={creating}>
                    {creating ? t("projects.creating") : t("projects.createProject")}
                  </Button>
                </div>
              </>
            )}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// -------------------------------------------------------------------------
// Shared sub-components (avoid JSX duplication)
// -------------------------------------------------------------------------

function FormFields({ name, setName, address, setAddress, postalCode, setPostalCode, city, setCity, description, setDescription, propertyId, setPropertyId, isGuest, t }: {
  name: string; setName: (v: string) => void;
  address: string; setAddress: (v: string) => void;
  postalCode: string; setPostalCode: (v: string) => void;
  city: string; setCity: (v: string) => void;
  description: string; setDescription: (v: string) => void;
  propertyId: string | null; setPropertyId: (v: string | null) => void;
  isGuest: boolean;
  t: (key: string, fallback?: string) => string;
}) {
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="cp-name">{t("projects.projectName")} *</Label>
        <Input id="cp-name" placeholder={t("projects.projectNamePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      {!isGuest && (
        <PropertyPicker
          value={propertyId}
          onChange={(id, property) => {
            setPropertyId(id);
            // Write-through copy: the project keeps its own address fields, so
            // every existing reader (ROT, quotes, RFQ clone) is untouched.
            setAddress(property?.address ?? "");
            setPostalCode(property?.postal_code ?? "");
            setCity(property?.city ?? "");
          }}
        />
      )}
      {!propertyId && (
        <>
          <div className="space-y-2">
            <Label htmlFor="cp-address">{t("projects.address")}</Label>
            <Input id="cp-address" placeholder={t("projects.addressPlaceholder")} value={address} onChange={(e) => setAddress(e.target.value)} />
            {!isGuest && (
              <SimilarAddressHint
                address={address}
                postalCode={postalCode}
                city={city}
                onPick={(property) => {
                  setPropertyId(property.id);
                  setAddress(property.address ?? "");
                  setPostalCode(property.postal_code ?? "");
                  setCity(property.city ?? "");
                }}
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="cp-postal">{t("projects.postalCode")}</Label>
              <Input id="cp-postal" placeholder="123 45" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp-city">{t("projects.city")}</Label>
              <Input id="cp-city" placeholder={t("projects.cityPlaceholder")} value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
          </div>
        </>
      )}
      <div className="space-y-2">
        <Label htmlFor="cp-desc">{t("projects.projectDescription")}</Label>
        <Textarea id="cp-desc" placeholder={t("projects.projectDescriptionPlaceholder")} value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
      </div>
    </>
  );
}

function StepButtons({ onBack, onNext, canNext, creating, t }: {
  onBack: () => void; onNext: () => void; canNext: boolean; creating: boolean;
  t: (key: string, fallback?: string) => string;
}) {
  return (
    <div className="flex gap-2">
      <Button type="button" variant="outline" onClick={onBack}>
        <ChevronLeft className="h-4 w-4 mr-1" />
        {t("projects.back")}
      </Button>
      <Button type="button" className="flex-1" onClick={onNext} disabled={!canNext}>
        {t("projects.next")}
        <ChevronRight className="h-4 w-4 ml-1" />
      </Button>
      <Button type="submit" variant="ghost" disabled={creating || !canNext}>
        {creating ? t("projects.creating") : t("projects.skipAndCreate")}
      </Button>
    </div>
  );
}
