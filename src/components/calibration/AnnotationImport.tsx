import { useRef, useState, type ChangeEvent } from 'react';
import styles from '../../pages/CalibrationPage.module.css';

interface AnnotationImportProps {
  error: string | null;
  onImport: (text: string) => void;
}

/** 区域 4：导入已有标注集 JSON（粘贴或选择文件） */
export default function AnnotationImport({ error, onImport }: AnnotationImportProps) {
  const [text, setText] = useState('');
  const [readError, setReadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      setText(content);
      setReadError(null);
      onImport(content);
    } catch {
      setReadError('读取文件失败，请重新选择或直接粘贴 JSON');
    }
  };

  return (
    <>
      <textarea
        className={styles.importArea}
        rows={5}
        value={text}
        placeholder='{"version":1,"createdAt":"...","source":"alipay","annotations":[...]}'
        aria-label="标注集 JSON"
        onChange={(event) => {
          setText(event.target.value);
          setReadError(null);
        }}
      />
      {(readError ?? error) ? (
        <p className={styles.errorBanner} role="alert">
          {readError ?? error}
        </p>
      ) : null}
      <div className={styles.importActions}>
        <button
          type="button"
          className="btn btnPrimary btnSm"
          disabled={!text.trim()}
          onClick={() => onImport(text)}
        >
          导入到工作台
        </button>
        <button
          type="button"
          className="btn btnSecondary btnSm"
          onClick={() => fileRef.current?.click()}
        >
          选择 JSON 文件
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="visuallyHidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={handleFile}
        />
        <span className={styles.importHint}>导入会覆盖当前浏览器里保存的标注集</span>
      </div>
    </>
  );
}
