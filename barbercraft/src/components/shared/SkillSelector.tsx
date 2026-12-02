"use client";

import * as React from "react";
import { Check, Plus, X } from "lucide-react";

export const DEFAULT_BARBER_SKILLS = [
  "Skin Fade",
  "Classic Cut",
  "French Crop",
  "Pompadour",
  "Hair Tattoo",
  "Beard Trim",
  "Coloring",
  "Hot Towel Massage",
];

interface SkillSelectorProps {
  selectedSkills: string[];
  onChange: (skills: string[]) => void;
  maxSkills?: number;
}

export function SkillSelector({
  selectedSkills,
  onChange,
  maxSkills = 15,
}: SkillSelectorProps) {
  const [customSkill, setCustomSkill] = React.useState("");
  const [skillError, setSkillError] = React.useState<string | null>(null);

  const customOnlySkills = selectedSkills.filter(
    (s) => !DEFAULT_BARBER_SKILLS.some((d) => d.toLowerCase() === s.toLowerCase())
  );

  const toggleSkill = (skill: string) => {
    setSkillError(null);
    const exists = selectedSkills.some((s) => s.toLowerCase() === skill.toLowerCase());
    if (exists) {
      onChange(selectedSkills.filter((s) => s.toLowerCase() !== skill.toLowerCase()));
      return;
    }
    if (selectedSkills.length >= maxSkills) {
      setSkillError(`Maksimal ${maxSkills} keahlian dapat dipilih.`);
      return;
    }
    onChange([...selectedSkills, skill]);
  };

  const handleAddCustom = () => {
    const cleaned = customSkill.trim().replace(/\s+/g, " ");
    setSkillError(null);

    if (cleaned.length < 2) {
      setSkillError("Nama keahlian minimal 2 karakter.");
      return;
    }
    if (cleaned.length > 40) {
      setSkillError("Nama keahlian maksimal 40 karakter.");
      return;
    }
    if (selectedSkills.length >= maxSkills) {
      setSkillError(`Maksimal ${maxSkills} keahlian dapat dipilih.`);
      return;
    }

    const matchedDefault = DEFAULT_BARBER_SKILLS.find(
      (d) => d.toLowerCase() === cleaned.toLowerCase()
    );
    const valueToAdd = matchedDefault ?? cleaned;

    if (selectedSkills.some((s) => s.toLowerCase() === valueToAdd.toLowerCase())) {
      setCustomSkill("");
      return;
    }

    onChange([...selectedSkills, valueToAdd]);
    setCustomSkill("");
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {DEFAULT_BARBER_SKILLS.map((skill) => {
          const isSelected = selectedSkills.some(
            (s) => s.toLowerCase() === skill.toLowerCase()
          );
          return (
            <button
              key={skill}
              type="button"
              onClick={() => toggleSkill(skill)}
              className={`h-9 px-3.5 rounded-full border text-xs sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                isSelected
                  ? "bg-[#1B1B1B] text-white border-[#1B1B1B]"
                  : "bg-white text-[#1B1B1B] border-[#E6DFD3] hover:border-[#F26B21] hover:bg-[#FFF9F0]"
              }`}
            >
              <span>{skill}</span>
              {isSelected && <Check className="w-3.5 h-3.5" />}
            </button>
          );
        })}

        {customOnlySkills.map((skill) => (
          <button
            key={skill}
            type="button"
            onClick={() => toggleSkill(skill)}
            className="h-9 px-3.5 rounded-full border text-xs sm:text-sm font-bold bg-[#F26B21] text-white border-[#F26B21] transition-colors cursor-pointer inline-flex items-center gap-1.5"
            title="Klik untuk menghapus keahlian kustom"
          >
            <span>{skill}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        ))}
      </div>

      {/* Input Keahlian Custom */}
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={customSkill}
          onChange={(e) => {
            setCustomSkill(e.target.value);
            if (skillError) setSkillError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddCustom();
            }
          }}
          maxLength={40}
          placeholder="Tambah keahlian lain (misal: Mullet, Perm, Cornrow)"
          className="flex-1 h-10 px-3.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs sm:text-sm text-[#1B1B1B] placeholder:text-[#8C8479] focus:outline-none focus:border-[#F26B21]"
        />
        <button
          type="button"
          onClick={handleAddCustom}
          className="h-10 px-3.5 rounded-[8px] border border-[#1B1B1B] bg-white hover:bg-[#FFF9F0] text-[#1B1B1B] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah</span>
        </button>
      </div>

      {skillError && (
        <p className="text-xs text-[#C0392B] font-medium">{skillError}</p>
      )}
    </div>
  );
}
