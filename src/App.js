import React, { useState, useRef, useEffect } from 'react';
import './App.css';


function App() {
  const [isCamera, setIsCamera] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [countdown, setCountdown] = useState(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [showStrip, setShowStrip] = useState(false);
  const [stripRevealing, setStripRevealing] = useState(false);
  const [borderColor, setBorderColor] = useState('#e6b3cc');
  const [bwEffect, setBwEffect] = useState(false);
  const [flash, setFlash] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const stripCanvasRef = useRef(null);

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return null;
    
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.95);
  };

  const startCamera = async () => {
    try {
      console.log('🎥 Requesting camera access...');
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 640, height: 480 }, 
        audio: false 
      });
      console.log('✅ Camera stream obtained:', stream);
      console.log('Stream active:', stream.active, 'Tracks:', stream.getTracks().length);
      
      streamRef.current = stream;
      setIsCamera(true);
      
      // Wait for next render cycle so video element is mounted
      await new Promise(resolve => setTimeout(resolve, 100));
      
      if (videoRef.current) {
        console.log('📹 Setting video source to element...');
        videoRef.current.srcObject = stream;
        
        videoRef.current.onloadedmetadata = () => {
          console.log('✅ Video metadata loaded! Dimensions:', videoRef.current.videoWidth, 'x', videoRef.current.videoHeight);
          videoRef.current.play()
            .then(() => console.log('✅ Video is playing!'))
            .catch(err => console.error('❌ Play error:', err));
        };
      } else {
        console.error('❌ Video element not found!');
      }
    } catch (err) {
      console.error('❌ Camera error:', err);
      alert('Could not access camera: ' + err.message);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCamera(false);
    setPhotos([]);
    setCountdown(null);
    setIsCapturing(false);
    setShowStrip(false);
    setStripRevealing(false);
  };

  const takePhotos = async () => {
    console.log('📸 Take Photos clicked!');
    if (isCapturing || !videoRef.current) {
      console.log('❌ Cannot take photos - capturing:', isCapturing, 'video:', !!videoRef.current);
      return;
    }

    console.log('✅ Starting photo sequence...');
    setIsCapturing(true);
    setPhotos([]);
    const newPhotos = [];


    for (let i = 0; i < 4; i++) {
      for (let count = 3; count > 0; count--) {
        setCountdown(count);
        await new Promise(r => setTimeout(r, 1000));
      }
      // Flash effect
      setCountdown(null);
      setFlash(true);
      await new Promise(r => setTimeout(r, 300));
      setFlash(false);
      const photo = capturePhoto();
      if (photo) {
        newPhotos.push(photo);
        setPhotos([...newPhotos]);
      }
      if (i < 3) {
        await new Promise(r => setTimeout(r, 1200));
      }
    }

    setCountdown(null);
    setIsCapturing(false);
    
    // Show strip first so canvas gets mounted
    setShowStrip(true);
    
    // Wait for canvas to mount, then generate strip
    await new Promise(r => setTimeout(r, 100));
    await generateStrip(newPhotos, borderColor, bwEffect);
    
    // Trigger reveal animation
    setStripRevealing(true);
  };

  const generateStrip = (photosList, borderColor = '#e6b3cc', bwEffect = false) => {
    return new Promise((resolve) => {
      // HD scale factor
      const scale = 3;
      const padding = 15 * scale;
      // Dynamically determine photo size based on video (camera) size
      let photoWidth = 120 * scale;
      let photoHeight = 90 * scale;
      const video = videoRef.current;
      if (video && video.videoWidth && video.videoHeight) {
        // Use the video aspect ratio, but keep a reasonable max size
        const aspect = video.videoWidth / video.videoHeight;
        // On mobile, use the actual video width (capped), else default
        if (window.innerWidth <= 768) {
          photoWidth = Math.min(video.videoWidth, 320) * scale / 2; // cap for mobile
          photoHeight = photoWidth / aspect;
        } else {
          photoWidth = Math.min(video.videoWidth, 180) * scale / 2; // cap for desktop
          photoHeight = photoWidth / aspect;
        }
      }
      const canvas = stripCanvasRef.current;
      if (!canvas) {
        resolve();
        return;
      }
      canvas.width = Math.round(photoWidth + (padding * 2));
      canvas.height = Math.round((photoHeight * 4) + (padding * 5));
      // Set display size to match the camera/video width (responsive)
      // Use a scale factor for crispness, but display at a reasonable size
      const displayWidth = Math.round(photoWidth / scale + (padding * 2) / scale);
      const displayHeight = Math.round((photoHeight * 4 + padding * 5) / scale);
      canvas.style.width = displayWidth + 'px';
      canvas.style.height = displayHeight + 'px';
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      let loaded = 0;
      const totalPhotos = photosList.length;
      if (totalPhotos === 0) {
        resolve();
        return;
      }
      photosList.forEach((photoData, index) => {
        const img = new Image();
        img.crossOrigin = 'Anonymous';
        img.onerror = (error) => {
          loaded++;
          if (loaded === totalPhotos) resolve();
        };
        img.onload = () => {
          const y = padding + (index * (photoHeight + padding));
          if (bwEffect) {
            // Draw image to temp canvas, convert to grayscale, then draw
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = photoWidth;
            tempCanvas.height = photoHeight;
            const tempCtx = tempCanvas.getContext('2d');
            tempCtx.drawImage(img, 0, 0, photoWidth, photoHeight);
            const imgData = tempCtx.getImageData(0, 0, photoWidth, photoHeight);
            for (let i = 0; i < imgData.data.length; i += 4) {
              const avg = (imgData.data[i] + imgData.data[i+1] + imgData.data[i+2]) / 3;
              imgData.data[i] = imgData.data[i+1] = imgData.data[i+2] = avg;
            }
            tempCtx.putImageData(imgData, 0, 0);
            ctx.drawImage(tempCanvas, padding, y, photoWidth, photoHeight);
          } else {
            ctx.drawImage(img, padding, y, photoWidth, photoHeight);
          }
          loaded++;
          if (loaded === totalPhotos) {
            // Border
            ctx.strokeStyle = borderColor;
            ctx.lineWidth = 3 * scale;
            ctx.beginPath();
            ctx.moveTo(8 * scale, 8 * scale);
            ctx.lineTo(canvas.width - 8 * scale, 10 * scale);
            ctx.lineTo(canvas.width - 10 * scale, canvas.height - 8 * scale);
            ctx.lineTo(10 * scale, canvas.height - 10 * scale);
            ctx.closePath();
            ctx.stroke();
            // Decorations
            ctx.fillStyle = borderColor;
            ctx.font = `${12 * scale}px Comic Sans MS, cursive`;
            ctx.fillText('♡', 12 * scale, 25 * scale);
            ctx.fillText('★', canvas.width - 28 * scale, 25 * scale);
            ctx.fillText('★', 12 * scale, canvas.height - 12 * scale);
            ctx.fillText('♡', canvas.width - 28 * scale, canvas.height - 12 * scale);
            resolve();
          }
        };
        img.src = photoData;
      });
    });
  };

  const downloadStrip = () => {
    const canvas = stripCanvasRef.current;
    if (!canvas) return;
    
    const link = document.createElement('a');
    link.download = `photobooth-${Date.now()}.jpg`;
    link.href = canvas.toDataURL('image/jpeg', 0.95);
    link.click();
  };
  
  const retakePhotos = () => {
    setPhotos([]);
    setShowStrip(false);
    setStripRevealing(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  return (
    <div className="App">
      <div className="container">
        <img src={process.env.PUBLIC_URL + '/title.png'} alt="Photobooth Title" className="title-img" style={{width: '95%', maxWidth: 520, margin: '0 auto 25px', display: 'block'}} />
        {!isCamera ? (
          <div className="start-screen">
            <div className="booth-illustration">
              <div className="booth-frame">
                <div className="booth-curtain booth-curtain-left"></div>
                <div className="booth-screen">
                  <div className="screen-shine"></div>
                  <div className="sample-photos">
                    <div className="sample-strip">
                      <div className="sample-photo"></div>
                      <div className="sample-photo"></div>
                      <div className="sample-photo"></div>
                      <div className="sample-photo"></div>
                    </div>
                  </div>
                </div>
                <div className="booth-curtain booth-curtain-right"></div>
              </div>
              <div className="booth-base">
                <div className="booth-slot"></div>
                <div className="booth-seat"></div>
              </div>
            </div>
            <p className="subtitle">Take 4 cute photos with a 3-second timer!</p>
            <button className="btn btn-primary btn-start" onClick={startCamera}>
              Enter Booth
            </button>
          </div>
        ) : (
          <>
            <div className="photobooth-frame">
              <div className="booth-top"></div>
              <div className="camera-section">
                <div className="video-container" style={{position: 'relative'}}>
                  <video ref={videoRef} autoPlay playsInline muted className="video" />
                  {countdown && <div className="countdown">{countdown}</div>}
                  {flash && <div className="flash" />}
                </div>
                <div className="controls">
                  <button className="btn btn-primary" onClick={takePhotos} disabled={isCapturing}>
                    {isCapturing ? 'Say Cheese!' : 'Take Photos'}
                  </button>
                  <button className="btn btn-secondary" onClick={stopCamera}>Exit Booth</button>
                </div>
              </div>
              
              <div className="strip-slot">
                {showStrip && !isCapturing && (
                  <div className={`strip-container ${stripRevealing ? 'revealing' : ''}`}> 
                    {/* 1. Photo strip appears first with animation */}
                    <canvas ref={stripCanvasRef} className="photo-strip" />
                    {/* 2. Options fade in above strip after reveal */}
                    <div className="strip-options" style={{
                      display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 24, margin: '24px 0 12px 0', opacity: stripRevealing ? 1 : 0, transition: 'opacity 0.7s 1.2s', pointerEvents: stripRevealing ? 'auto' : 'none'}}>
                      <label style={{display: 'flex', alignItems: 'center', fontFamily: 'Playfair Display, serif', fontWeight: 700, fontSize: '0.95rem', gap: 8, cursor: 'pointer', color: '#e6b3cc', letterSpacing: '0.5px', textTransform: 'uppercase'}}>
                        <span style={{marginRight: 2, fontFamily: 'Playfair Display, serif', textTransform: 'uppercase'}}>BORDER COLOR</span>
                        <span style={{position: 'relative', display: 'inline-block', width: 24, height: 24}}>
                          <input
                            type="color"
                            value={borderColor}
                            onChange={e => {
                              setBorderColor(e.target.value);
                              generateStrip(photos, e.target.value, bwEffect);
                            }}
                            style={{opacity: 0, width: 24, height: 24, margin: 0, position: 'absolute', left: 0, top: 0, cursor: 'pointer'}}
                          />
                          <span style={{
                            display: 'inline-block',
                            width: 24,
                            height: 24,
                            borderRadius: 6,
                            border: '2px solid #e6b3cc',
                            background: borderColor,
                            boxShadow: '0 1px 3px rgba(230,179,204,0.10)',
                            position: 'absolute',
                            left: 0,
                            top: 0,
                            pointerEvents: 'none',
                          }} />
                        </span>
                      </label>
                      <label style={{display: 'flex', alignItems: 'center', fontFamily: 'Playfair Display, serif', fontWeight: 700, fontSize: '0.95rem', gap: 8, cursor: 'pointer', color: '#e6b3cc', letterSpacing: '0.5px', textTransform: 'uppercase'}}>
                        <span style={{marginRight: 2, fontFamily: 'Playfair Display, serif', textTransform: 'uppercase'}}>BLACK & WHITE</span>
                        <span style={{position: 'relative', display: 'inline-block', width: 24, height: 24}}>
                          <input
                            type="checkbox"
                            checked={bwEffect}
                            onChange={e => {
                              setBwEffect(e.target.checked);
                              generateStrip(photos, borderColor, e.target.checked);
                            }}
                            style={{opacity: 0, width: 24, height: 24, margin: 0, position: 'absolute', left: 0, top: 0, cursor: 'pointer'}}
                          />
                          <span style={{
                            display: 'inline-block',
                            width: 24,
                            height: 24,
                            borderRadius: 6,
                            border: '2px solid #e6b3cc',
                            background: '#fff',
                            boxShadow: '0 1px 3px rgba(230,179,204,0.10)',
                            position: 'absolute',
                            left: 0,
                            top: 0,
                            pointerEvents: 'none',
                          }}>
                            {bwEffect && (
                              <svg width="24" height="24" viewBox="0 0 24 24" style={{display: 'block'}}>
                                <rect x="5" y="11" width="4" height="7" rx="2" fill="#e6b3cc"/>
                                <rect x="11" y="7" width="4" height="11" rx="2" fill="#e6b3cc"/>
                              </svg>
                            )}
                          </span>
                        </span>
                      </label>
                    </div>
                    {/* 3. Buttons fade in below strip after options */}
                    <div className="strip-actions" style={{
                      opacity: stripRevealing ? 1 : 0,
                      transition: 'opacity 0.7s 1.7s',
                      pointerEvents: stripRevealing ? 'auto' : 'none',
                      display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 24, flexWrap: 'wrap', marginTop: 8
                    }}>
                      <button className="btn btn-download" onClick={downloadStrip}>
                        Download Strip
                      </button>
                      <button className="btn btn-retake" onClick={retakePhotos}>
                        Take More
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default App;
