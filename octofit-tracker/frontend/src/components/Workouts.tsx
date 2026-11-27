import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type Workout = { title: string; reason?: string; focus?: string; minutes?: number; difficulty?: string };

export default function Workouts() {
  const [suggestions, setSuggestions] = useState<Workout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getJson<{ suggestions: Workout[] }>('/api/workouts/suggestions/mona%40example.com')
      .then((data) => setSuggestions(data.suggestions))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Unable to load workout suggestions'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section>
      <h2 className="h4">Workout suggestions</h2>
      {loading && <p role="status">Loading workout suggestions...</p>}
      {!loading && error && <p role="alert">Unable to load workout suggestions: {error}</p>}
      {!loading && !error && suggestions.length === 0 && <p>No workout suggestions found.</p>}
      {!loading && !error && suggestions.length > 0 && (
        <ul className="list-group">
          {suggestions.map((suggestion, index) => (
            <li className="list-group-item" key={`${suggestion.title}-${index}`}>
              <strong>{suggestion.title}</strong>{suggestion.reason ? ` - ${suggestion.reason}` : ''}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
