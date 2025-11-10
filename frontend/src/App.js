import React, { useEffect, useState } from 'react';

function App() {
  const [ranking, setRanking] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // ✅ Llamada correcta al backend a través de Nginx
    fetch('/api/ranking')
      .then(res => res.json())
      .then(data => {
        setRanking(data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  if (loading) return <div>Cargando ranking...</div>;

  return (
    <div>
      <h1>Ranking KMs OnChainkms</h1>
      <ul>
        {Object.entries(ranking).map(([user, kms]) => (
          <li key={user}>{user}: {kms.toFixed(2)} km</li>
        ))}
      </ul>
    </div>
  );
}

export default App;
