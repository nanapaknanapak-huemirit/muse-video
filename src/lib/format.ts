import type { ProviderId } from '../data/catalog';

export function formatUsd(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCost(value: number): string {
  return value <= 0 ? 'Free' : formatUsd(value);
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date);
}

export function timeAgo(iso: string): string {
  const date = new Date(iso);
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(iso);
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.max(0, seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function renderPhase(elapsedSeconds: number, provider: ProviderId = 'gemini'): string {
  if (provider === 'zhipu') {
    if (elapsedSeconds < 12) return 'Sending your prompt to Zhipu';
    if (elapsedSeconds < 45) return 'Directing the scene';
    if (elapsedSeconds < 110) return 'Rendering your video';
    return 'Finishing your clip';
  }
  if (provider === 'clod') {
    if (elapsedSeconds < 12) return 'Sending your prompt to CLōD';
    if (elapsedSeconds < 45) return 'Directing the scene';
    if (elapsedSeconds < 110) return 'Rendering picture and sound';
    return 'Finishing your clip';
  }
  if (elapsedSeconds < 12) return 'Sending your prompt to Gemini';
  if (elapsedSeconds < 45) return 'Directing the scene';
  if (elapsedSeconds < 110) return 'Rendering picture and sound';
  return 'Finishing your clip';
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function truncate(text: string, max = 120): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}
