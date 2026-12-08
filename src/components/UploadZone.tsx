import { useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import styles from './UploadZone.module.css';

interface UploadZoneProps {
  onFiles: (files: File[]) => void;
  accept?: string;
  disabled?: boolean;
}

/** 拖拽上传区：支持拖拽、点击、键盘（Tab + Enter / Space） */
export default function UploadZone({
  onFiles,
  accept = '.csv,text/csv',
  disabled = false,
}: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragActive, setDragActive] = useState(false);

  const openPicker = () => {
    if (!disabled) inputRef.current?.click();
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (disabled) return;
    dragDepth.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!disabled) event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragActive(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragActive(false);
    if (disabled) return;
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) onFiles(files);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openPicker();
    }
  };

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-label="上传支付宝或微信账单 CSV 文件"
      aria-disabled={disabled}
      className={`${styles.zone} ${dragActive ? styles.dragActive : ''} ${
        disabled ? styles.disabled : ''
      }`}
      onClick={openPicker}
      onKeyDown={handleKeyDown}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className={styles.icon} aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path
            d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M4 16.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5" strokeLinecap="round" />
        </svg>
      </div>
      <p className={styles.title}>
        把账单 CSV 拖到这里，或 <span className={styles.browse}>点击选择文件</span>
      </p>
      <p className={styles.hint}>支持支付宝 / 微信 / 招商 / 工行 / 建行等 8 种账单格式，最大 50MB</p>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="visuallyHidden"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        onChange={(event) => {
          const files = event.target.files ? Array.from(event.target.files) : [];
          if (files.length > 0) onFiles(files);
          event.target.value = '';
        }}
      />
    </div>
  );
}
