'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Trophy, Upload, Calendar, Tag, AlertTriangle, Image as ImageIcon, Trash2 } from 'lucide-react';
import { Achievement } from '@/lib/types';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/components/Auth/AuthProvider';
import {
  MAX_ACHIEVEMENT_PHOTOS,
  buildAchievementPhotoPath,
  canAddMorePhotos,
  getAchievementPhotos,
} from '@/lib/achievementPhotos';
import { compressImageFile } from '@/lib/imageCompression';
import {
  DEFAULT_ACHIEVEMENT_IMAGE_ACCEPT,
  getLocalPhotoInputAccept,
} from '@/lib/imagePickerHelper';

interface AddAchievementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (achievement: Achievement) => void;
  onDelete?: (id: string) => void;
  editingAchievement?: Achievement | null;
}

interface DraftPhoto {
  id: string;
  previewUrl: string;
  blob?: Blob;
}

const CATEGORIES = [
  'Competition & Hackathon',
  'Club & Society',
  'Academic & Dean’s List',
  'Leadership & Volunteering',
  'Workshop & Certification',
  'Sports & Culture',
];

export function AddAchievementModal({
  isOpen,
  onClose,
  onSave,
  onDelete,
  editingAchievement,
}: AddAchievementModalProps) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [role, setRole] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<DraftPhoto[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [photoInputAccept, setPhotoInputAccept] = useState(DEFAULT_ACHIEVEMENT_IMAGE_ACCEPT);
  const { user } = useAuth();

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
    setPhotoInputAccept(
      getLocalPhotoInputAccept(
        typeof navigator !== 'undefined' ? navigator.userAgent : '',
        'achievement'
      )
    );
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  useEffect(() => {
    if (editingAchievement) {
      setTitle(editingAchievement.title);
      setDate(editingAchievement.date);
      setRole(editingAchievement.role || '');
      setCategory(editingAchievement.category || CATEGORIES[0]);
      setDescription(editingAchievement.description);
      const existing = getAchievementPhotos(editingAchievement);
      setPhotos(
        existing.map((url, idx) => ({
          id: `existing-${editingAchievement.id}-${idx}`,
          previewUrl: url,
        }))
      );
    } else {
      setTitle('');
      setDate(new Date().toISOString().split('T')[0]);
      setRole('');
      setCategory(CATEGORIES[0]);
      setDescription('');
      setPhotos([]);
    }
    setImageError(null);
    setIsProcessingImage(false);
    setIsSaving(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [editingAchievement, isOpen]);

  if (!mounted || !isOpen) return null;

  const canAddMore = canAddMorePhotos(photos.map((p) => p.previewUrl));

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    setImageError(null);

    const remainingSlots = MAX_ACHIEVEMENT_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setImageError(`Maximum of ${MAX_ACHIEVEMENT_PHOTOS} photos reached. Remove one to add another.`);
      return;
    }

    const filesToProcess = selectedFiles.slice(0, remainingSlots);
    const skippedCount = selectedFiles.length - filesToProcess.length;

    setIsProcessingImage(true);
    try {
      const results = await Promise.allSettled(
        filesToProcess.map((file) => compressImageFile(file, 1280, 0.78))
      );

      const added: DraftPhoto[] = [];
      const errors: string[] = [];

      results.forEach((res, idx) => {
        if (res.status === 'fulfilled') {
          added.push({
            id: `draft-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
            previewUrl: res.value.dataUrl,
            blob: res.value.blob,
          });
        } else {
          const msg =
            res.reason instanceof Error
              ? res.reason.message
              : 'Could not process one of the selected images.';
          errors.push(msg);
        }
      });

      if (added.length > 0) {
        setPhotos((prev) => [...prev, ...added].slice(0, MAX_ACHIEVEMENT_PHOTOS));
      }

      if (skippedCount > 0) {
        errors.unshift(
          `Only ${remainingSlots} more photo${remainingSlots === 1 ? '' : 's'} allowed (max ${MAX_ACHIEVEMENT_PHOTOS}). ${skippedCount} extra file${skippedCount === 1 ? ' was' : 's were'} skipped.`
        );
      }

      if (errors.length > 0) {
        setImageError(errors[0]);
      }
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleRemovePhoto = (photoId: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    setImageError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isProcessingImage || isSaving) return;

    setIsSaving(true);
    const achievementId = editingAchievement ? editingAchievement.id : `ach-${Date.now()}`;
    const ts = Date.now();
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    const cappedPhotos = photos.slice(0, MAX_ACHIEVEMENT_PHOTOS);

    const resolvedUrls: string[] = [];

    try {
      for (let index = 0; index < cappedPhotos.length; index += 1) {
        const photo = cappedPhotos[index];

        if (photo.previewUrl.startsWith('https://')) {
          resolvedUrls.push(photo.previewUrl);
          continue;
        }

        if (user && isOnline) {
          try {
            const uploadBlob =
              photo.blob ?? (await (await fetch(photo.previewUrl)).blob());
            const filePath = buildAchievementPhotoPath(user.id, achievementId, index, ts);
            const { error: uploadErr } = await supabase.storage
              .from('achievement-photos')
              .upload(filePath, uploadBlob, {
                cacheControl: '3600',
                upsert: true,
                contentType: 'image/jpeg',
              });

            if (!uploadErr) {
              const { data } = supabase.storage
                .from('achievement-photos')
                .getPublicUrl(filePath);
              resolvedUrls.push(data.publicUrl);
              continue;
            }
            console.warn('Supabase storage upload error:', uploadErr);
          } catch (err) {
            console.error('Storage upload error:', err);
          }
        }

        resolvedUrls.push(photo.previewUrl);
      }
    } finally {
      setIsSaving(false);
    }

    const photoUrls = resolvedUrls.slice(0, MAX_ACHIEVEMENT_PHOTOS);
    const hasCloudUrl = photoUrls.some((u) => u.startsWith('https://'));

    const entry: Achievement = {
      id: achievementId,
      title: title.trim(),
      date: date || new Date().toISOString().split('T')[0],
      role: role.trim() || undefined,
      category,
      description: description.trim(),
      photoUrls,
      photoUrl: photoUrls[0] || null,
      imageBase64: hasCloudUrl ? null : (photoUrls[0] || null),
    };

    onSave(entry);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="achievement-modal-title"
        className="relative w-full sm:max-w-xl max-h-[92dvh] sm:max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-card border border-b-0 sm:border-b border-border shadow-card overflow-hidden"
      >
        {/* Mobile drag handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        {/* Pinned Header */}
        <div className="shrink-0 flex items-center justify-between px-4 py-3.5 sm:p-5 border-b border-border bg-bg/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 shrink-0 rounded-lg bg-accent/15 text-accent flex items-center justify-center font-bold">
              <Trophy size={18} />
            </div>
            <div className="min-w-0">
              <h2 id="achievement-modal-title" className="text-base font-bold text-fg truncate">
                {editingAchievement ? 'Edit Programme / Achievement' : 'Add Programme Joined / Achievement'}
              </h2>
              <p className="text-xs text-muted truncate">Upload up to 5 photos and share what you achieved</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 p-2 rounded-lg text-muted hover:text-fg hover:bg-card-hover transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body + Pinned Footer */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          {imageError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2"
            >
              <AlertTriangle size={15} className="shrink-0" />
              <span>{imageError}</span>
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-muted mb-1.5">
              Programme / Event Title <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. 1st Place — UniKL National Hackathon 2024"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm placeholder:text-muted/60 outline-none transition-colors"
            />
          </div>

          {/* Date & Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-muted mb-1.5 flex items-center gap-1">
                <Calendar size={12} /> Event Date <span className="text-rose-400">*</span>
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm outline-none transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted mb-1.5 flex items-center gap-1">
                <Tag size={12} /> Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm outline-none transition-colors cursor-pointer"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c} className="bg-card text-fg">
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Role */}
          <div>
            <label className="block text-xs font-semibold text-muted mb-1.5">
              Your Role / Position
            </label>
            <input
              type="text"
              placeholder="e.g. Lead Developer / Committee Member / Participant"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm placeholder:text-muted/60 outline-none transition-colors"
            />
          </div>

          {/* Multi-Photo Upload Area */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-semibold text-muted flex items-center gap-1">
                <ImageIcon size={12} /> Programme Photos
              </label>
              <span className="text-xs font-semibold text-muted tabular-nums">
                {photos.length} / {MAX_ACHIEVEMENT_PHOTOS} photos
              </span>
            </div>

            {photos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-3">
                {photos.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className="relative aspect-[4/3] rounded-xl border border-border overflow-hidden bg-bg/60 group"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.previewUrl}
                      alt={`Programme preview ${idx + 1}`}
                      className="w-full h-full object-cover object-center"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/70 text-[10px] font-bold text-white tabular-nums">
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(photo.id)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/75 hover:bg-rose-600 text-white border border-white/15 transition-colors"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (!canAddMore) {
                  setImageError(`Maximum of ${MAX_ACHIEVEMENT_PHOTOS} photos reached. Remove one to add another.`);
                  return;
                }
                fileInputRef.current?.click();
              }}
              disabled={isProcessingImage || isSaving}
              className={`w-full border-2 border-dashed rounded-xl p-5 text-center transition-colors ${
                canAddMore
                  ? 'cursor-pointer border-border hover:border-accent/50 bg-bg/40 hover:bg-bg/60'
                  : 'cursor-not-allowed border-border/60 bg-bg/20 opacity-65'
              }`}
            >
              <div className="w-9 h-9 rounded-full bg-card border border-border flex items-center justify-center mx-auto text-accent mb-2">
                <Upload size={17} />
              </div>
              <p className="text-xs font-semibold text-fg">
                {isProcessingImage
                  ? 'Compressing photos...'
                  : canAddMore
                    ? photos.length > 0
                      ? 'Click to add more photos'
                      : 'Click to upload event photos'
                    : `Limit reached (${MAX_ACHIEVEMENT_PHOTOS} / ${MAX_ACHIEVEMENT_PHOTOS} photos)`}
              </p>
              <p className="text-[11px] text-muted mt-0.5">
                PNG, JPG, WEBP or HEIC — up to {MAX_ACHIEVEMENT_PHOTOS} photos (max 25 MB each, auto-compressed)
              </p>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={photoInputAccept}
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-muted mb-1.5">
              About This Programme & What You Did <span className="text-rose-400">*</span>
            </label>
            <textarea
              required
              rows={4}
              placeholder="Tell about what you did, your responsibilities, key learnings, and achievements in this programme..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-bg border border-border focus:border-accent text-fg text-sm placeholder:text-muted/60 outline-none transition-colors resize-none leading-relaxed"
            />
          </div>

          </div>

          {/* Pinned Actions Footer */}
          <div className="shrink-0 px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] sm:pb-4 border-t border-border bg-card flex items-center justify-between gap-2">
            {editingAchievement && onDelete ? (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => {
                  onDelete(editingAchievement.id);
                  onClose();
                }}
                className="min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Trash2 size={14} />
                <span>Delete</span>
                <span className="hidden sm:inline">Entry</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold text-muted hover:text-fg hover:bg-card-hover transition-colors whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isProcessingImage || isSaving}
                className="min-h-[44px] px-4 sm:px-5 py-2 rounded-xl text-xs font-bold bg-accent text-accent-fg hover:opacity-90 shadow-glow transition-all disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {isSaving ? (
                  'Saving...'
                ) : editingAchievement ? (
                  <>
                    <span className="sm:hidden">Save</span>
                    <span className="hidden sm:inline">Save Changes</span>
                  </>
                ) : (
                  <>
                    <span className="sm:hidden">Save</span>
                    <span className="hidden sm:inline">Save Achievement</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
