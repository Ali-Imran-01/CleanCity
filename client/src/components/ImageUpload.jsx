import { useEffect, useRef, useState } from 'react';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Photo picker with a live preview. Calls onChange(File | null). */
export default function ImageUpload({ id = 'complaint-image', file, onChange, maxMB = 5, onInvalid }) {
  const inputRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      if (inputRef.current) inputRef.current.value = '';
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleChange = (event) => {
    const chosen = event.target.files && event.target.files[0];
    if (!chosen) {
      onChange(null);
      return;
    }
    if (!ALLOWED_TYPES.includes(chosen.type)) {
      event.target.value = '';
      onInvalid?.('Please choose a JPG, PNG or WEBP image.');
      return;
    }
    if (chosen.size > maxMB * 1024 * 1024) {
      event.target.value = '';
      onInvalid?.(`The image must be smaller than ${maxMB} MB.`);
      return;
    }
    onChange(chosen);
  };

  return (
    <div className="image-upload">
      <input ref={inputRef} id={id} type="file" accept={ALLOWED_TYPES.join(',')} onChange={handleChange} className="image-upload__input" />
      {previewUrl && (
        <div className="image-upload__preview">
          <img src={previewUrl} alt="Selected complaint preview" />
          <button type="button" className="button button--outline button--small" onClick={() => onChange(null)}>Remove photo</button>
        </div>
      )}
    </div>
  );
}
