import { useState } from 'react';
import { Link } from 'react-router-dom';
import Field from '../components/Field';
import Alert from '../components/Alert';
import ImageUpload from '../components/ImageUpload';
import LocationPicker from '../components/LocationPicker';
import Loader from '../components/Loader';
import { useAuth } from '../context/AuthContext';
import { useMeta } from '../context/MetaContext';
import { useToast } from '../context/ToastContext';
import { createComplaint } from '../services/complaintService';

const EMPTY_FORM = { title: '', category: '', province: '', city: '', area: '', address: '', description: '' };

/** Mirrors the server's rules so mistakes are shown next to the field before anything is sent. */
function validate(form, location, bounds) {
  const errors = {};
  if (form.title.trim().length < 5 || form.title.trim().length > 100) errors.title = 'Title must be between 5 and 100 characters.';
  if (!form.category) errors.category = 'Please choose a category.';
  if (!form.province) errors.province = 'Please choose a province / region.';
  if (!form.city) errors.city = 'Please choose a city.';
  if (form.area.trim().length < 2) errors.area = 'Please enter your area or neighbourhood.';
  if (form.description.trim().length < 15) errors.description = 'Please describe the issue in at least 15 characters.';
  if (location && bounds && (location.lat < bounds.minLat || location.lat > bounds.maxLat || location.lng < bounds.minLng || location.lng > bounds.maxLng)) {
    errors.location = 'The pinned location must be inside Pakistan.';
  }
  return errors;
}

export default function ReportPage() {
  const { user, loading } = useAuth();
  const { categories, locations, imageMaxMB, mapBounds } = useMeta();
  const toast = useToast();

  const [form, setForm] = useState(EMPTY_FORM);
  const [image, setImage] = useState(null);
  const [location, setLocation] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState(null);

  if (loading) return <div className="page container"><Loader label="Checking your session…" /></div>;

  if (!user) {
    return (
      <div className="page container">
        <div className="surface surface--narrow prompt">
          <p className="eyebrow">LOGIN REQUIRED</p>
          <h1 className="page-title">Log in to report an issue</h1>
          <p>Complaints are linked to your account so you can follow their progress and rate the result.</p>
          <div className="prompt__actions">
            <Link className="button button--primary" to="/login" state={{ from: '/report' }}>Login</Link>
            <Link className="button button--outline" to="/register" state={{ from: '/report' }}>Create account</Link>
          </div>
        </div>
      </div>
    );
  }

  if (created) {
    return (
      <div className="page container">
        <div className="surface surface--narrow success-card">
          <div className="success-card__icon">✓</div>
          <h1 className="page-title">Complaint submitted</h1>
          <p>Save this tracking ID. You can use it any time to check progress:</p>
          <p className="tracking-id" data-testid="tracking-id">{created.trackingId}</p>
          <div className="prompt__actions">
            <button
              type="button"
              className="button button--outline"
              onClick={() => navigator.clipboard?.writeText(created.trackingId).then(() => toast.success('Tracking ID copied.')).catch(() => toast.error('Could not copy. Please copy it manually.'))}
            >
              Copy ID
            </button>
            <Link className="button button--primary" to={`/track/${created.trackingId}`}>Track this complaint</Link>
            <button type="button" className="button button--soft" onClick={() => setCreated(null)}>Report another issue</button>
          </div>
        </div>
      </div>
    );
  }

  const setField = (key) => (event) => {
    const { value } = event.target;
    setForm((current) => ({ ...current, [key]: value, ...(key === 'province' ? { city: '' } : {}) }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitError('');
    const found = validate(form, location, mapBounds);
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error('Please fix the highlighted fields.');
      return;
    }

    const body = new FormData();
    Object.entries(form).forEach(([key, value]) => body.append(key, value.trim()));
    if (image) body.append('image', image);
    if (location) {
      body.append('lat', String(location.lat));
      body.append('lng', String(location.lng));
    }

    setSubmitting(true);
    try {
      const data = await createComplaint(body);
      setCreated(data.complaint);
      setForm(EMPTY_FORM);
      setImage(null);
      setLocation(null);
      toast.success('Complaint submitted successfully.');
    } catch (error) {
      setSubmitError(error.message);
      toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page container">
      <div className="section-heading">
        <p className="eyebrow">MAKE YOUR VOICE COUNT</p>
        <h1 className="page-title">Report a sanitation issue</h1>
        <p>Fill in the details below. A photo and a map pin help the team find and fix the problem faster.</p>
      </div>

      <form className="surface form-grid" onSubmit={handleSubmit} noValidate>
        <Field label="Complaint title" htmlFor="title" error={errors.title} full>
          <input id="title" className="input" maxLength={100} placeholder="e.g. Garbage has not been collected" value={form.title} onChange={setField('title')} />
        </Field>

        <Field label="Issue category" htmlFor="category" error={errors.category}>
          <select id="category" className="input" value={form.category} onChange={setField('category')}>
            <option value="">Choose a category</option>
            {categories.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </Field>

        <Field label="Province / Region" htmlFor="province" error={errors.province}>
          <select id="province" className="input" value={form.province} onChange={setField('province')}>
            <option value="">Choose province / region</option>
            {Object.keys(locations).map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </Field>

        <Field label="City" htmlFor="city" error={errors.city}>
          <select id="city" className="input" value={form.city} onChange={setField('city')} disabled={!form.province}>
            <option value="">{form.province ? 'Choose city' : 'Choose a province first'}</option>
            {(locations[form.province] || []).map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </Field>

        <Field label="Area / Neighbourhood" htmlFor="area" error={errors.area}>
          <input id="area" className="input" maxLength={100} placeholder="e.g. Johar Town" value={form.area} onChange={setField('area')} />
        </Field>

        <Field label="Street address or nearby landmark" htmlFor="address" optional full>
          <input id="address" className="input" maxLength={250} placeholder="Street, block, or a nearby landmark" value={form.address} onChange={setField('address')} />
        </Field>

        <Field label="Describe the issue" htmlFor="description" error={errors.description} hint={`${form.description.length}/2000 · Do not include passwords or identity numbers.`} full>
          <textarea id="description" className="input" rows={5} maxLength={2000} placeholder="Explain what happened and where the sanitation issue can be found…" value={form.description} onChange={setField('description')} />
        </Field>

        <Field label="Upload a photo" htmlFor="complaint-image" optional hint={`JPG, PNG or WEBP · up to ${imageMaxMB} MB. A clear photo helps the team understand the issue.`} full>
          <ImageUpload file={image} onChange={setImage} maxMB={imageMaxMB} onInvalid={(message) => toast.error(message)} />
        </Field>

        <Field label="Pin the location on the map" optional error={errors.location} full>
          <LocationPicker value={location} onChange={setLocation} bounds={mapBounds} />
        </Field>

        <div className="form-bottom field--full">
          <Alert>{submitError}</Alert>
          <p>After submitting, you will receive a unique tracking ID.</p>
          <button type="submit" className="button button--primary" disabled={submitting}>
            {submitting ? 'Submitting…' : <>Submit Complaint <span aria-hidden="true">→</span></>}
          </button>
        </div>
      </form>
    </div>
  );
}
