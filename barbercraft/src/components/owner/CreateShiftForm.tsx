"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bookmark, Plus, X } from "lucide-react";
import { FormSection, Stepper, MoneyInput } from "@/components/shared/FormComponents";
import { SkillChip } from "@/components/shared/Chips";
import {
  createShiftAction,
  createBulkShiftsAction,
  createShiftTemplateAction,
  deleteShiftTemplateAction,
} from "@/app/(owner)/owner/shift/baru/actions";
import { formatDateId, formatRupiah, getWibDateString } from "@/lib/format";
import { copy } from "@/lib/copy";
import type { ShiftTemplate } from "@prisma/client";

const POPULAR_SKILLS = [
  "Skin Fade",
  "Classic Cut",
  "French Crop",
  "Pompadour",
  "Beard Trim",
  "Hair Tattoo",
  "Coloring",
  "Hot Towel Massage",
];

const EXPERIENCE_OPTIONS = [
  { label: "Tanpa minimum pengalaman", value: "none" },
  { label: "Minimal 1 tahun", value: "1" },
  { label: "Minimal 2 tahun", value: "2" },
  { label: "Minimal 3 tahun", value: "3" },
  { label: "Minimal 5 tahun (Senior)", value: "5" },
];

interface CreateShiftFormProps {
  initialTemplates?: ShiftTemplate[];
}

export function CreateShiftForm({ initialTemplates = [] }: CreateShiftFormProps) {
  const router = useRouter();
  const [isPending, setIsPending] = React.useState(false);
  const [generalError, setGeneralError] = React.useState<string | null>(null);
  const [infoMessage, setInfoMessage] = React.useState<string | null>(null);

  // Template State
  const [templates, setTemplates] = React.useState<ShiftTemplate[]>(initialTemplates);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = React.useState(false);
  const [templateName, setTemplateName] = React.useState("");
  const [isSavingTemplate, setIsSavingTemplate] = React.useState(false);

  // Mode Tanggal: SINGLE vs MULTI
  const [dateMode, setDateMode] = React.useState<"SINGLE" | "MULTI">("SINGLE");
  const todayWib = React.useMemo(() => getWibDateString(new Date()), []);

  // Form State
  const [title, setTitle] = React.useState("");
  const [date, setDate] = React.useState("");
  const [multiDateInput, setMultiDateInput] = React.useState("");
  const [selectedDates, setSelectedDates] = React.useState<string[]>([]);
  const [startTime, setStartTime] = React.useState("10.00");
  const [endTime, setEndTime] = React.useState("18.00");
  const [payAmount, setPayAmount] = React.useState(250000);
  const [capsterCount, setCapsterCount] = React.useState(1);
  const [minExperienceYears, setMinExperienceYears] = React.useState<number | null>(null);
  const [selectedSkills, setSelectedSkills] = React.useState<string[]>(["Skin Fade", "Classic Cut"]);
  const [notes, setNotes] = React.useState("");
  const [notifyFavorites, setNotifyFavorites] = React.useState(false);

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const handleApplyTemplate = (tpl: ShiftTemplate) => {
    setTitle(tpl.title);
    setStartTime(tpl.startTime);
    setEndTime(tpl.endTime);
    setCapsterCount(tpl.capsterCount);
    setPayAmount(tpl.payAmount);
    setSelectedSkills(tpl.requiredSkills ?? []);
    setNotes(tpl.notes ?? "");
    setGeneralError(null);
    setInfoMessage(copy.bulkShift.templateAppliedMsg(tpl.name));
  };

  const handleDeleteTemplate = async (tplId: string) => {
    setGeneralError(null);
    const res = await deleteShiftTemplateAction(tplId);
    if (!res.ok) {
      setGeneralError(res.error || "Gagal menghapus template shift.");
      return;
    }
    setTemplates((prev) => prev.filter((t) => t.id !== tplId));
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneralError(null);
    setInfoMessage(null);

    if (title.trim().length < 3) {
      setIsTemplateModalOpen(false);
      setGeneralError("Isi judul shift minimal 3 karakter sebelum menyimpan sebagai template.");
      return;
    }

    setIsSavingTemplate(true);
    const res = await createShiftTemplateAction({
      name: templateName.trim(),
      title: title.trim(),
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      capsterCount,
      payType: "FLAT",
      payAmount,
      requiredSkills: selectedSkills,
      notes: notes.trim() || undefined,
    });
    setIsSavingTemplate(false);

    if (!res.ok) {
      setGeneralError(res.error || "Gagal menyimpan template shift.");
      return;
    }

    setTemplates((prev) => [res.data.template, ...prev]);
    setTemplateName("");
    setIsTemplateModalOpen(false);
    setInfoMessage(copy.bulkShift.templateSavedMsg);
  };

  const handleAddMultiDate = () => {
    if (!multiDateInput) return;
    setGeneralError(null);

    if (multiDateInput < todayWib) {
      setGeneralError("Pilih hari ini atau tanggal mendatang (WIB).");
      return;
    }
    if (selectedDates.includes(multiDateInput)) {
      setMultiDateInput("");
      return;
    }
    if (selectedDates.length >= 14) {
      setGeneralError("Maksimal 14 tanggal dalam satu pembuatan batch.");
      return;
    }

    setSelectedDates((prev) => [...prev, multiDateInput].sort());
    setMultiDateInput("");
  };

  const handleRemoveMultiDate = (target: string) => {
    setSelectedDates((prev) => prev.filter((d) => d !== target));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsPending(true);
    setGeneralError(null);
    setInfoMessage(null);

    if (dateMode === "MULTI") {
      const result = await createBulkShiftsAction({
        title: title.trim(),
        dates: selectedDates,
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        payAmount,
        capsterCount,
        minExperienceYears,
        requiredSkills: selectedSkills,
        notes: notes.trim(),
        notifyFavorites,
      });

      setIsPending(false);
      if (result.ok) {
        router.push("/owner/shift");
        router.refresh();
      } else {
        setGeneralError(result.error || "Gagal menerbitkan daftar shift.");
      }
      return;
    }

    const result = await createShiftAction({
      title: title.trim(),
      date,
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      payAmount,
      capsterCount,
      minExperienceYears,
      requiredSkills: selectedSkills,
      notes: notes.trim(),
      notifyFavorites,
    });

    setIsPending(false);

    if (result.ok) {
      router.push("/owner/shift");
      router.refresh();
    } else if (result.error) {
      setGeneralError(result.error);
    }
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Bar Template Tersimpan */}
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-[#F26B21]" />
              <h2 className="text-sm font-bold text-[#1B1B1B]">
                {copy.bulkShift.templatesSectionTitle}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                setGeneralError(null);
                setIsTemplateModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs font-bold text-[#1B1B1B] hover:border-[#1B1B1B] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{copy.bulkShift.saveTemplateBtn}</span>
            </button>
          </div>

          {templates.length === 0 ? (
            <p className="text-xs text-[#5C5C5C]">{copy.bulkShift.templatesEmpty}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="inline-flex items-center rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => handleApplyTemplate(tpl)}
                    className="px-3 py-1.5 text-left text-xs font-semibold text-[#1B1B1B] hover:bg-white cursor-pointer"
                  >
                    <span className="font-bold">{tpl.name}</span>
                    <span className="text-[#5C5C5C] ml-1.5">
                      ({tpl.startTime}-{tpl.endTime} • {formatRupiah(tpl.payAmount)})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(tpl.id)}
                    aria-label={`${copy.bulkShift.deleteTemplateBtn} ${tpl.name}`}
                    className="px-2 py-1.5 border-l border-[#E6DFD3] text-[#5C5C5C] hover:text-[#C0392B] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {generalError && (
          <div className="p-4 bg-[#FFF9F0] border border-[#C0392B] rounded-[10px] text-sm text-[#C0392B]">
            {generalError}
          </div>
        )}

        {infoMessage && (
          <div className="p-4 bg-[#FFF9F0] border border-[#0F5C3A] rounded-[10px] text-sm text-[#0F5C3A]">
            {infoMessage}
          </div>
        )}

        {/* Main Form Card */}
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 sm:p-8 space-y-8">
          {/* Section 1: Detail & Waktu */}
          <FormSection title={copy.ownerNewShift.sections.time}>
            <div>
              <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                Judul Shift
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="contoh: Shift Akhir Pekan Cabang Kemang"
                required
                className="w-full h-12 px-3.5 bg-white border border-[#E6DFD3] rounded-[10px] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21] transition-colors"
              />
            </div>

            {/* Sakelar Mode Satu Tanggal vs Banyak Tanggal */}
            <div className="pt-2 space-y-2">
              <label className="block text-xs font-bold text-[#1B1B1B] uppercase">
                {copy.bulkShift.modeLabel}
              </label>
              <div className="inline-grid grid-cols-2 gap-1.5 p-1 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3]">
                <button
                  type="button"
                  onClick={() => setDateMode("SINGLE")}
                  className={`px-4 py-2 rounded-[8px] text-xs font-bold cursor-pointer ${
                    dateMode === "SINGLE"
                      ? "bg-[#1B1B1B] text-white"
                      : "text-[#1B1B1B]"
                  }`}
                >
                  {copy.bulkShift.singleDateMode}
                </button>
                <button
                  type="button"
                  onClick={() => setDateMode("MULTI")}
                  className={`px-4 py-2 rounded-[8px] text-xs font-bold cursor-pointer ${
                    dateMode === "MULTI"
                      ? "bg-[#1B1B1B] text-white"
                      : "text-[#1B1B1B]"
                  }`}
                >
                  {copy.bulkShift.multiDateMode}
                </button>
              </div>
            </div>

            {dateMode === "SINGLE" ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                    {copy.ownerNewShift.fields.date}
                  </label>
                  <input
                    type="date"
                    min={todayWib}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required={dateMode === "SINGLE"}
                    className="w-full h-12 px-3.5 bg-white border border-[#E6DFD3] rounded-[10px] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                    {copy.ownerNewShift.fields.startTime}
                  </label>
                  <input
                    type="text"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    placeholder="10.00"
                    required
                    className="w-full h-12 px-3.5 bg-white border border-[#E6DFD3] rounded-[10px] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                    {copy.ownerNewShift.fields.endTime}
                  </label>
                  <input
                    type="text"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    placeholder="18.00"
                    required
                    className="w-full h-12 px-3.5 bg-white border border-[#E6DFD3] rounded-[10px] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21] transition-colors"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4 pt-2">
                <div className="p-4 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-[#1B1B1B] uppercase">
                      {copy.bulkShift.selectedDatesLabel} ({selectedDates.length}/14)
                    </label>
                    <p className="text-xs text-[#5C5C5C] mt-0.5">
                      {copy.bulkShift.multiDateHint}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      min={todayWib}
                      value={multiDateInput}
                      onChange={(e) => setMultiDateInput(e.target.value)}
                      className="h-11 px-3.5 bg-white border border-[#E6DFD3] rounded-[10px] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21]"
                    />
                    <button
                      type="button"
                      onClick={handleAddMultiDate}
                      disabled={!multiDateInput || selectedDates.length >= 14}
                      className="inline-flex items-center gap-1.5 h-11 px-4 rounded-[10px] border border-[#1B1B1B] bg-[#1B1B1B] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{copy.bulkShift.addDateBtn}</span>
                    </button>
                  </div>

                  {selectedDates.length === 0 ? (
                    <p className="text-xs text-[#5C5C5C]">{copy.bulkShift.emptyDates}</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {selectedDates.map((ymd) => (
                        <span
                          key={ymd}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-white border border-[#E6DFD3] text-xs font-semibold text-[#1B1B1B]"
                        >
                          <span>
                            {formatDateId(`${ymd}T12:00:00+07:00`)} ({ymd})
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveMultiDate(ymd)}
                            aria-label={`Hapus ${ymd}`}
                            className="text-[#5C5C5C] hover:text-[#C0392B] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                      {copy.ownerNewShift.fields.startTime}
                    </label>
                    <input
                      type="text"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      placeholder="10.00"
                      required
                      className="w-full h-12 px-3.5 bg-white border border-[#E6DFD3] rounded-[10px] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21] transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                      {copy.ownerNewShift.fields.endTime}
                    </label>
                    <input
                      type="text"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      placeholder="18.00"
                      required
                      className="w-full h-12 px-3.5 bg-white border border-[#E6DFD3] rounded-[10px] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21] transition-colors"
                    />
                  </div>
                </div>
              </div>
            )}
          </FormSection>

          {/* Section 2: Kebutuhan */}
          <FormSection title={copy.ownerNewShift.sections.requirements}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                  {copy.ownerNewShift.fields.capsterCount}
                </label>
                <Stepper
                  value={capsterCount}
                  onChange={setCapsterCount}
                  min={1}
                  max={10}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                  {copy.ownerNewShift.fields.minExperience}
                </label>
                <select
                  value={minExperienceYears !== null ? String(minExperienceYears) : "none"}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMinExperienceYears(val === "none" ? null : parseInt(val, 10));
                  }}
                  className="w-full h-12 px-3.5 bg-white text-[#1B1B1B] border border-[#E6DFD3] rounded-[10px] text-sm outline-none focus:border-[#F26B21] transition-colors cursor-pointer"
                >
                  {EXPERIENCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="text-[#1B1B1B] bg-white py-1">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2">
              <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-2">
                {copy.ownerNewShift.fields.skills}
              </label>
              <div className="flex flex-wrap gap-2">
                {POPULAR_SKILLS.map((skill) => (
                  <SkillChip
                    key={skill}
                    label={skill}
                    selected={selectedSkills.includes(skill)}
                    onClick={() => toggleSkill(skill)}
                  />
                ))}
              </div>
            </div>
          </FormSection>

          {/* Section 3: Bayaran */}
          <FormSection title={copy.ownerNewShift.sections.pay}>
            <div>
              <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                {copy.ownerNewShift.fields.payAmount}
              </label>
              <MoneyInput
                value={payAmount}
                onChange={setPayAmount}
                placeholder="250.000"
              />
            </div>
          </FormSection>

          {/* Section 4: Catatan */}
          <FormSection title={copy.ownerNewShift.sections.notes}>
            <div>
              <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                {copy.ownerNewShift.fields.notes}
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Contoh: Harap membawa clipper sendiri, seragam kaos hitam disediakan."
                className="w-full p-3.5 bg-white border border-[#E6DFD3] rounded-[10px] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21] transition-colors resize-none placeholder:text-[#5C5C5C]/60"
              />
            </div>

            <label className="flex items-start gap-3 p-4 rounded-[10px] border border-[#E6DFD3] bg-[#FFF9F0] cursor-pointer">
              <input
                type="checkbox"
                checked={notifyFavorites}
                onChange={(e) => setNotifyFavorites(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#F26B21] cursor-pointer"
              />
              <span className="space-y-0.5">
                <span className="block text-xs font-bold text-[#1B1B1B]">
                  {copy.favorites.notifyFavoritesCheckbox}
                </span>
                <span className="block text-xs text-[#5C5C5C]">
                  {copy.favorites.notifyFavoritesHint}
                </span>
              </span>
            </label>
          </FormSection>
        </div>

        {/* Buttons */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            href="/owner/shift"
            className="px-5 py-2.5 rounded-[10px] border border-[#E6DFD3] text-sm font-bold text-[#1B1B1B] hover:bg-black/5 min-h-[48px] inline-flex items-center justify-center transition-colors"
          >
            {copy.ownerNewShift.cancelBtn}
          </Link>
          <button
            type="submit"
            disabled={isPending || (dateMode === "MULTI" && selectedDates.length < 2)}
            className="bg-[#F26B21] hover:bg-[#D85812] active:scale-95 text-white font-bold px-6 py-2.5 rounded-[10px] text-sm min-h-[48px] transition-all disabled:opacity-50 cursor-pointer"
          >
            {isPending
              ? "Menerbitkan..."
              : dateMode === "MULTI" && selectedDates.length >= 2
              ? copy.bulkShift.publishBulkBtn(selectedDates.length)
              : copy.ownerNewShift.publishBtn}
          </button>
        </div>
      </form>

      {/* Modal Simpan sebagai Template */}
      {isTemplateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1B1B1B]">
                {copy.bulkShift.saveTemplateModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setIsTemplateModalOpen(false)}
                className="p-1 text-[#5C5C5C] hover:text-[#1B1B1B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                  {copy.bulkShift.templateNameLabel}
                </label>
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder={copy.bulkShift.templateNamePlaceholder}
                  required
                  minLength={2}
                  maxLength={60}
                  className="w-full h-11 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsTemplateModalOpen(false)}
                  className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] text-xs font-semibold text-[#1B1B1B]"
                >
                  {copy.ownerNewShift.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={isSavingTemplate}
                  className="px-4 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {isSavingTemplate
                    ? copy.bulkShift.savingTemplateBtn
                    : copy.bulkShift.confirmSaveTemplateBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
