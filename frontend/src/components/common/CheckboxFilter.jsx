import { useEffect, useRef } from 'react';

export default function CheckboxFilter({ label, options, value, onChange, className = '' }) {
  const root = useRef(null);
  const selected = Array.isArray(value) ? value.map(String) : [];
  const allSelected = options.length > 0 && selected.length === options.length;
  const selectedLabels = options.filter((option) => selected.includes(String(option.value))).map((option) => option.label);
  const summary = allSelected ? `All ${label.toLowerCase()}` : selected.length === 0 ? `Choose ${label.toLowerCase()}` : selectedLabels.length === 1 ? selectedLabels[0] : `${selectedLabels.length} selected`;
  useEffect(() => {
    function closeOutside(event) {
      if (root.current && !root.current.contains(event.target)) root.current.open = false;
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);
  function toggle(optionValue, checked) {
    const next = checked ? [...new Set([...selected, String(optionValue)])] : selected.filter((item) => item !== String(optionValue));
    onChange(next);
  }
  return <details ref={root} className={`checkbox-filter ${className}`}>
    <summary aria-label={`${label}: ${summary}`}><span>{summary}</span><i aria-hidden="true" /></summary>
    <div className="checkbox-filter-menu" role="group" aria-label={label}>
      <label className="checkbox-filter-all"><input type="checkbox" checked={allSelected} onChange={(event) => onChange(event.target.checked ? options.map((option) => String(option.value)) : [])} /><span>All</span></label>
      <div className="checkbox-filter-options">{options.map((option) => <label key={option.value}>
        <input type="checkbox" checked={selected.includes(String(option.value))} onChange={(event) => toggle(option.value, event.target.checked)} />
        <span>{option.label}</span>
      </label>)}</div>
    </div>
  </details>;
}
