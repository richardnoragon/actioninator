import React, { useState, useEffect } from 'react';
import type { FormEvent, ChangeEvent } from 'react';
import { Category, AVAILABLE_SYMBOLS, categoryService } from '../../services/categoryService';
import './Categories.css';

interface CategoryFormProps {
  category?: Category;
  onSubmit: (category: Category) => Promise<void>;
  onCancel: () => void;
  busy?: boolean;
}

const CategoryForm: React.FC<CategoryFormProps> = ({ category, onSubmit, onCancel, busy }) => {
  const [formData, setFormData] = useState<Category>({
    name: category?.name || '',
    color: category?.color || '#808080',
    symbol: category?.symbol || 'circle',
    ...category
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!busy) await onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="category-form">
      <div className="form-group">
        <label htmlFor="name">Name</label>
        <input
          type="text"
          id="name"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="color">Color</label>
        <div className="color-input">
          <input
            type="color"
            id="color"
            value={formData.color}
            onChange={(e) => setFormData({ ...formData, color: e.target.value })}
          />
          <span>{formData.color}</span>
        </div>
      </div>

      <div className="form-group">
        <label htmlFor="symbol">Symbol</label>
        <select
          id="symbol"
          value={formData.symbol}
          onChange={(e) => setFormData({ ...formData, symbol: e.target.value })}
        >
          {AVAILABLE_SYMBOLS.map((symbol) => (
            <option key={symbol} value={symbol}>
              {symbol.charAt(0).toUpperCase() + symbol.slice(1)}
            </option>
          ))}
        </select>
      </div>

      <div className="preview">
        <div
          className="category-symbol"
          style={{
            backgroundColor: formData.color,
            WebkitMaskImage: `url(/symbols/${formData.symbol}.svg)`,
            maskImage: `url(/symbols/${formData.symbol}.svg)`
          }}
        />
        <span>{formData.name}</span>
      </div>

      <div className="form-actions">
        <button type="submit" disabled={busy}>{category ? 'Update' : 'Create'}</button>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
};

export const CategoryManager: React.FC = () => {
  const loadVersion = React.useRef(0);
  const pending = React.useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    void loadCategories();
    return () => { loadVersion.current += 1; };
  }, []);

  const loadCategories = async () => {
    const version = ++loadVersion.current;
    setError('');
    try {
      const loadedCategories = await categoryService.getCategories();
      if (version === loadVersion.current) setCategories(loadedCategories);
    } catch (error) {
      console.error('Failed to load categories:', error);
      if (version === loadVersion.current) setError('Could not refresh categories. Saved changes are retained.');
    }
  };

  const handleCreateCategory = async (category: Category) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try {
      const id = await categoryService.createCategory(category);
      setCategories(previous => [...previous, { ...category, id }]);
      await loadCategories();
      setShowForm(false);
    } catch (error) {
      console.error('Failed to create category:', error);
      setError('Could not save the category. Your changes are retained.');
    } finally { pending.current = false; setBusy(false); }
  };

  const handleUpdateCategory = async (category: Category) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try {
      await categoryService.updateCategory(category);
      setCategories(previous => previous.map(item => item.id === category.id ? category : item));
      await loadCategories();
      setSelectedCategory(null);
      setShowForm(false);
    } catch (error) {
      console.error('Failed to update category:', error);
      setError('Could not save the category. Your changes are retained.');
    } finally { pending.current = false; setBusy(false); }
  };

  const handleDeleteCategory = async (id: number) => {
    if (pending.current) return;
    if (window.confirm('Are you sure you want to delete this category?')) {
      pending.current = true; setBusy(true); setError('');
      try {
        await categoryService.deleteCategory(id);
        setCategories(previous => previous.filter(item => item.id !== id));
        await loadCategories();
      } catch (error) {
        console.error('Failed to delete category:', error);
        setError('Could not delete the category. Please try again.');
      } finally { pending.current = false; setBusy(false); }
    }
  };

  const handleExportCategories = async () => {
    try {
      const jsonData = await categoryService.exportCategories();
      const blob = new Blob([jsonData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'categories.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export categories:', error);
    }
  };

  const handleImportCategories = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const jsonData = await file.text();
      await categoryService.importCategories(jsonData);
      await loadCategories();
      setImportError(null);
    } catch (error) {
      console.error('Failed to import categories:', error);
      setImportError('Failed to import categories. Please check the file format.');
    }
    // Reset file input
    event.target.value = '';
  };

  return (
    <div className="category-manager">
      {error && <p role="alert">{error} <button onClick={() => void loadCategories()}>Retry</button></p>}
      <div className="category-header">
        <h2>Categories</h2>
        <div className="category-actions">
          <button disabled={busy} onClick={() => { setSelectedCategory(null); setShowForm(true); }}>Create Category</button>
          <button onClick={handleExportCategories}>Export</button>
          <label className="import-button">
            Import
            <input
              type="file"
              accept=".json"
              onChange={handleImportCategories}
              style={{ display: 'none' }}
            />
          </label>
        </div>
      </div>

      {importError && (
        <div className="error-message">{importError}</div>
      )}

      {showForm && (
        <div className="modal">
          <CategoryForm
            busy={busy}
            category={selectedCategory || undefined}
            onSubmit={selectedCategory ? handleUpdateCategory : handleCreateCategory}
            onCancel={() => {
              setShowForm(false);
              setSelectedCategory(null);
            }}
          />
        </div>
      )}

      <div className="categories-list">
        {categories.map((category) => (
          <div key={category.id} className="category-item">
            <div
              className="category-symbol"
              style={{
                backgroundColor: category.color,
                WebkitMaskImage: `url(/symbols/${category.symbol}.svg)`,
                maskImage: `url(/symbols/${category.symbol}.svg)`
              }}
            />
            <span className="category-name">{category.name}</span>
            <div className="category-item-actions">
              <button disabled={busy}
                onClick={() => {
                  setSelectedCategory(category);
                  setShowForm(true);
                }}
              >
                Edit
              </button>
              <button disabled={busy} onClick={() => category.id && handleDeleteCategory(category.id)}>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
