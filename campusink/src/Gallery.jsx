import React, { useEffect, useRef, useState } from "react";

const url = (id) => `https://images.unsplash.com/photo-${id}?w=600&q=80&auto=format&fit=crop`;

// Images through an array
const IMAGES = [
  { id: 1, title: "Coding", src: url("1517180102446-f3ece451e9d8") },
  { id: 2, title: "Campus", src: url("1523240795612-9a054b0db644") },
  { id: 3, title: "Library", src: url("1521587760476-6c12a4b040da") },
];

// Promise: hands back the array after a short delay, like a server would
const fetchImages = () =>
  new Promise((resolve) => setTimeout(() => resolve(IMAGES), 800));

export default function Gallery() {
  const [images, setImages] = useState([]);       // useState: data on screen
  const [search, setSearch] = useState("");       // useState: typed text
  const inputRef = useRef(null);                  // useRef: points to the input

  useEffect(() => {                               // useEffect: runs once on load
    fetchImages().then(setImages);
  }, []);

  const handleFocus = () => inputRef.current.focus();

  const shown = images.filter((img) =>
    img.title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <section style={{ position: "relative", zIndex: 2, maxWidth: 1000, margin: "0 auto", padding: "48px 20px" }}>
      <h2>Campus Gallery</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "16px 0" }}>
        <input ref={inputRef} value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder="Search images" style={{ padding: 10, borderRadius: 8 }} />
        <button className="btn" onClick={handleFocus}>Focus Input</button>
      </div>
      {images.length === 0 && <p>Loading...</p>}
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        {shown.map((img) => (
          <figure key={img.id} style={{ margin: 0 }}>
            <img src={img.src} alt={img.title} style={{ width: "100%", height: 170, objectFit: "cover", borderRadius: 12 }} />
            <figcaption>{img.title}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
