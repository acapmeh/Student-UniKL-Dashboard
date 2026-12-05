'use client';

import React, { useState, useEffect, useRef } from 'react';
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
  const { user } = useAuth();

  const fileInputRef = useRef<HTMLInputElement>(null);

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

  if (!isOpen) return null;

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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-xl rounded-2xl bg-card border border-border shadow-card overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-bg/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 shrink-0 rounded-lg bg-accent/15 text-accent flex items-center justify-center font-bold">
              <Trophy size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-fg truncate">
                {editingAchievement ? 'Edit Programme / Achievement' : 'Add Programme Joined / Achievement'}
              </h2>
              <p className="text-xs text-muted">Upload up to 5 photos and share what you achieved</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 p-1.5 rounded-lg text-muted hover:text-fg hover:bg-card-hover transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto">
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
                PNG, JPG or WEBP — up to {MAX_ACHIEVEMENT_PHOTOS} photos (max 8 MB each, auto-compressed)
              </p>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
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

          {/* Actions */}
          <div className="pt-4 border-t border-border flex items-center justify-between gap-2">
            {editingAchievement && onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingAchievement.id);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors inline-flex items-center gap-1"
              >
                <Trash2 size={13} /> Delete Entry
              </button>
            ) : <div />}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-muted hover:text-fg hover:bg-card-hover transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isProcessingImage || isSaving}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-accent text-accent-fg hover:opacity-90 shadow-glow transition-all disabled:opacity-60"
              >
                {isSaving
                  ? 'Saving...'
                  : editingAchievement
                    ? 'Save Changes'
                    : 'Save Achievement'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
