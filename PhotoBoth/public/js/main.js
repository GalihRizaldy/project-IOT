document.addEventListener('DOMContentLoaded', () => {
    // --- Elements ---
    const video = document.getElementById('webcam');
    const canvas = document.getElementById('canvas');
    const snapBtn = document.getElementById('snapBtn');
    const orientationBtn = document.getElementById('orientationBtn');
    const collageBtn = document.getElementById('collageBtn');
    const cameraContainer = document.getElementById('cameraContainer');
    const flash = document.getElementById('flash');
    const countdownEl = document.getElementById('countdown');
    const countdownNum = document.getElementById('countdownRequest');
    const shutterSound = document.getElementById('shutterSound');
    
    // Gallery Elements
    const viewGalleryBtn = document.getElementById('viewGalleryBtn');
    const closeGalleryBtn = document.getElementById('closeGalleryBtn');
    const galleryDrawer = document.getElementById('galleryDrawer');
    const galleryGrid = document.getElementById('galleryGrid');
    const galleryOverlay = document.getElementById('galleryOverlay');

    // Modal Elements
    const imageModal = document.getElementById('imageModal');
    const modalImage = document.getElementById('modalImage');
    const closeModalBtn = document.getElementById('closeModalBtn');
    const modalDownloadBtn = document.getElementById('modalDownloadBtn');

    // About Modal Elements
    const aboutModal = document.getElementById('aboutModal');
    const aboutTrigger = document.getElementById('aboutTrigger');
    const closeAboutBtn = document.getElementById('closeAboutBtn');

    let db;
    let stream;
    let isCollageMode = false;

    // --- View Containers ---
    const normalView = document.getElementById('normalView');
    const collageView = document.getElementById('collageView');
    const slots = [
        document.getElementById('slot-0'),
        document.getElementById('slot-1'),
        document.getElementById('slot-2'),
        document.getElementById('slot-3')
    ];

    // --- 1. Camera Setup ---
    async function initCamera() {
        try {
            stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    width: { ideal: 1920, min: 1280 }, // Down from 4K to 1080p for better mobile performance
                    height: { ideal: 1080, min: 720 },
                    facingMode: 'user' 
                } 
            });
            video.srcObject = stream;
            // Initially put video in normal view
            normalView.appendChild(video);
        } catch (err) {
            console.error("Error accessing webcam:", err);
            alert("Please enable camera access to use Photo Both.");
        }
    }

    // --- 2. IndexedDB Setup ---
    const request = indexedDB.open('PhotoBoothDB', 1);

    request.onupgradeneeded = (e) => {
        db = e.target.result;
        if (!db.objectStoreNames.contains('photos')) {
            db.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
        }
    };

    request.onsuccess = (e) => {
        db = e.target.result;
        loadGallery();
    };

    request.onerror = (e) => {
        console.error("IndexedDB Error:", e);
    };

    // --- 3. Core Functions ---
    function playShutter() {
        shutterSound.currentTime = 0;
        shutterSound.play().catch(e => console.log('Audio play failed', e)); 
        
        // Instant ON
        flash.style.transition = 'none';
        flash.style.opacity = '1';
        
        // Force browser to render the '1' state    
        flash.offsetHeight; 

        setTimeout(() => {
            // Smooth fade OUT
            flash.style.transition = 'opacity 0.3s ease-out';
            flash.style.opacity = '0';
        }, 50); // Stay bright for 50ms
    }

    function captureFrame() {
        const ctx = canvas.getContext('2d');
        
        // Determine target aspect ratio based on current mode
        const targetRatio = isLandscape ? 4/3 : 3/4;
        
        const videoW = video.videoWidth;
        const videoH = video.videoHeight;
        const videoRatio = videoW / videoH;
        
        const sx = (videoRatio > targetRatio) ? (videoW - videoH * targetRatio) / 2 : 0;
        const sy = (videoRatio > targetRatio) ? 0 : (videoH - videoW / targetRatio) / 2;
        const sWidth = (videoRatio > targetRatio) ? videoH * targetRatio : videoW;
        const sHeight = (videoRatio > targetRatio) ? videoH : videoW / targetRatio;

        // TARGET ADAPTIVE RESOLUTION (Optimize for mobile)
        const isMobile = window.innerWidth < 768;
        const baseRes = isMobile ? 1400 : 2000; // Lower resolution on mobile to save memory/cpu
        if (isLandscape) {
            canvas.width = baseRes;
            canvas.height = baseRes / targetRatio; // 1500px for 4:3
        } else {
            canvas.height = baseRes;
            canvas.width = baseRes * targetRatio; // 1500px for 3:4
        }
        
        // Use imageSmoothingEnabled for better upscaling
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // Flip context horizontally to match mirror view
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        
        // Draw into the high-res canvas
        ctx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, canvas.width, canvas.height);
        
        // Reset transformation
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        return canvas.toDataURL('image/png');
    }

    function savePhoto(dataUrl) {
        const transaction = db.transaction(['photos'], 'readwrite');
        const store = transaction.objectStore('photos');
        const photo = {
            data: dataUrl,
            timestamp: new Date().getTime()
        };
        store.add(photo);
        transaction.oncomplete = () => {
            loadGallery();
        };
    }

    function deletePhoto(id) {
         const transaction = db.transaction(['photos'], 'readwrite');
         const store = transaction.objectStore('photos');
         store.delete(id);
         transaction.oncomplete = () => {
             loadGallery();
         };
    }

    // --- 4. Orientation & Snap Logic ---
    let isLandscape = window.innerWidth >= 768; // Desktop default = landscape

    // Initialize aspect ratio
    if (isLandscape) {
        cameraContainer.classList.remove('aspect-[3/4]');
        cameraContainer.classList.add('aspect-[4/3]');
    }

    orientationBtn.addEventListener('click', () => {
        isLandscape = !isLandscape;
        
        // Toggle Classes
        cameraContainer.classList.toggle('aspect-[3/4]', !isLandscape);
        cameraContainer.classList.toggle('aspect-[4/3]', isLandscape);
        
        // Update Icon
        const icon = orientationBtn.querySelector('span');
        if (isLandscape) {
            icon.innerText = 'stay_primary_landscape';
            icon.classList.add('text-electric-purple');
        } else {
            icon.innerText = 'stay_primary_portrait';
            icon.classList.remove('text-electric-purple');
        }
    });

    snapBtn.addEventListener('click', () => {
        if (isCollageMode) {
            startCollage();
        } else {
            playShutter();
            const photoData = captureFrame();
            savePhoto(photoData);
        }
    });

    // --- 5. Collage Logic ---
    collageBtn.addEventListener('click', () => {
        isCollageMode = !isCollageMode;
        
        if (isCollageMode) {
            collageBtn.querySelector('span:last-child').classList.remove('hidden');
            collageBtn.classList.add('bg-gray-100');
            enterCollageMode();
        } else {
            collageBtn.querySelector('span:last-child').classList.add('hidden');
            collageBtn.classList.remove('bg-gray-100');
            exitCollageMode();
        }
    });

    function enterCollageMode() {
        normalView.classList.add('opacity-0', 'pointer-events-none');
        collageView.classList.remove('opacity-0', 'pointer-events-none');
        
        // Reset slots
        slots.forEach(slot => {
            slot.innerHTML = '';
        });

        // Move video to Slot 0 initially
        slots[0].appendChild(video);
        video.play();
    }

    function exitCollageMode() {
        collageView.classList.add('opacity-0', 'pointer-events-none');
        normalView.classList.remove('opacity-0', 'pointer-events-none');
        
        // Move video back to Normal View
        normalView.appendChild(video);
        video.play();
    }

    // Helper for pure delay
    const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    async function startCollage() {
        snapBtn.disabled = true;
        const frames = [];

        // Loop through 4 slots
        for (let i = 0; i < 4; i++) {
            // 1. Move video to current slot
            slots[i].appendChild(video);
            video.play();

            // 2. Countdown 5 seconds
            await doCountdown(5);
            
            // 3. Take Photo
            playShutter();
            
            // Capture and Create Image Element in visual slot
            const frameData = captureFrame();
            frames.push(frameData);
            
            const img = document.createElement('img');
            img.src = frameData;
            img.className = "w-full h-full object-cover"; 
            
            // Fix the image into the slot
            slots[i].appendChild(img);
            
            // 4. Review Pause (2 seconds)
            if (i < 3) {
                await delay(2000); 
                // Move video to next slot for next round
                slots[i+1].appendChild(video);
                video.play();
            }
        }

        // Generate Final merged image
        const finalImage = await mergeCollage(frames);
        savePhoto(finalImage);
        
        // Cleanup / Finish
        snapBtn.disabled = false;
        
        // Reset slots for next round after delay
        await delay(1000);
        slots.forEach(s => {
            const img = s.querySelector('img');
            if(img) img.remove();
        });
        
        // Reset video to slot 0
        slots[0].appendChild(video);
        video.play();
    }

    function doCountdown(seconds) {
        return new Promise(resolve => {
            countdownEl.classList.remove('hidden');
            let counter = seconds;
            countdownNum.innerText = counter;

            const interval = setInterval(() => {
                counter--;
                if (counter > 0) {
                    countdownNum.innerText = counter;
                } else {
                    clearInterval(interval);
                    countdownEl.classList.add('hidden');
                    resolve();
                }
            }, 1000);
        });
    }

    function mergeCollage(images) {
        return new Promise((resolve) => {
            const mergedCanvas = document.createElement('canvas');
            const ctx = mergedCanvas.getContext('2d');
            
            // Optimization: Set max width to 1920px (Full HD)
            const totalWidth = 1920; 
            const singleW = totalWidth / 2;
            const targetRatio = isLandscape ? 4/3 : 3/4;
            const singleH = singleW / targetRatio;
            const totalHeight = singleH * 2;
            
            mergedCanvas.width = totalWidth;
            mergedCanvas.height = totalHeight;

            // Fill background
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, mergedCanvas.width, mergedCanvas.height);
            
            // Gap for "Border" effect
            const gap = 15; 

            let loadedCount = 0;
            images.forEach((src, index) => {
                const img = new Image();
                img.onload = () => {
                    const col = index % 2;
                    const row = Math.floor(index / 2);

                    let x = col * singleW;
                    let y = row * singleH;
                    let drawW = singleW;
                    let drawH = singleH;

                    // Adjust for gap
                    if (col === 0) { x += gap; drawW -= (gap * 1.5); }
                    if (col === 1) { x += (gap * 0.5); drawW -= (gap * 1.5); }
                    if (row === 0) { y += gap; drawH -= (gap * 1.5); }
                    if (row === 1) { y += (gap * 0.5); drawH -= (gap * 1.5); }

                    ctx.drawImage(img, x, y, drawW, drawH);
                    
                    loadedCount++;
                    if (loadedCount === 4) {
                        // Using 0.92 for a good balance between size and quality on mobile
                        resolve(mergedCanvas.toDataURL('image/jpeg', 0.92));
                    }
                };
                img.src = src;
            });
        });
    }

    function loadGallery() {
        const transaction = db.transaction(['photos'], 'readonly');
        const store = transaction.objectStore('photos');
        const request = store.getAll();

        request.onsuccess = () => {
            const photos = request.result.reverse(); 
            galleryGrid.innerHTML = '';
            
            photos.forEach(photo => {
                if (!photo.data) return;

                const div = document.createElement('div');
                div.className = 'gallery-item relative rounded-xl overflow-hidden shadow-md bg-white border border-gray-100';
                
                div.innerHTML = `
                    <img src="${photo.data}" class="w-full h-full object-cover">
                    <div class="absolute inset-0 bg-black/20 opacity-0 hover:opacity-100 transition-opacity flex justify-end items-start p-2 gap-2">
                        <button onclick="event.stopPropagation(); downloadPhoto('${photo.data}', ${photo.timestamp})" class="w-8 h-8 bg-white/90 rounded-full flex items-center justify-center shadow">
                            <span class="material-icons-round text-sm">download</span>
                        </button>
                        <button onclick="event.stopPropagation(); deletePhoto(${photo.id})" class="w-8 h-8 bg-white/90 rounded-full flex items-center justify-center shadow text-red-500">
                            <span class="material-icons-round text-sm">delete</span>
                        </button>
                    </div>
                `;

                div.onclick = () => openModal(photo);
                galleryGrid.appendChild(div);
            });
        };
    }

    // --- Modal Functions ---
    function openModal(photo) {
        modalImage.src = photo.data;
        imageModal.classList.remove('hidden');
        
        try {
            const byteString = atob(photo.data.split(',')[1]);
            const mimeString = photo.data.split(',')[0].split(':')[1].split(';')[0];
            const ab = new ArrayBuffer(byteString.length);
            const ia = new Uint8Array(ab);
            for (let i = 0; i < byteString.length; i++) {
                ia[i] = byteString.charCodeAt(i);
            }
            const blob = new Blob([ab], {type: mimeString});
            const blobUrl = URL.createObjectURL(blob);
            
            modalDownloadBtn.href = blobUrl;
            
            const date = new Date(photo.timestamp);
            const filename = `photobooth-full-${date.getTime()}.png`;
            modalDownloadBtn.download = filename;
        } catch(e) {
            modalDownloadBtn.href = photo.data;
        }
    }

    closeModalBtn.addEventListener('click', () => {
        imageModal.classList.add('hidden');
        modalImage.src = '';
    });

    imageModal.addEventListener('click', (e) => {
        if (e.target === imageModal) {
            imageModal.classList.add('hidden');
            modalImage.src = '';
        }
    });

    // --- Global Helpers ---
    window.deletePhoto = (id) => {
        if(confirm('Delete this photo?')) {
            deletePhoto(id); 
        }
    };
    window.deletePhotoRef = window.deletePhoto;

    const resetGalleryBtn = document.getElementById('resetGalleryBtn');
    resetGalleryBtn.addEventListener('click', () => {
        if(confirm('WARNING: Are you sure you want to delete ALL photos? This cannot be undone.')) {
            const transaction = db.transaction(['photos'], 'readwrite');
            const store = transaction.objectStore('photos');
            const request = store.clear();
            
            request.onsuccess = () => {
                loadGallery();
            };
            
            request.onerror = (e) => {
                console.error("Error clearing database:", e);
                alert("Failed to reset gallery.");
            };
        }
    });

    window.downloadPhoto = (dataUrl, timestamp) => {
        const link = document.createElement('a');
        try {
            const byteString = atob(dataUrl.split(',')[1]);
            const mimeString = dataUrl.split(',')[0].split(':')[1].split(';')[0];
            const ab = new ArrayBuffer(byteString.length);
            const ia = new Uint8Array(ab);
            for (let i = 0; i < byteString.length; i++) {
                ia[i] = byteString.charCodeAt(i);
            }
            const blob = new Blob([ab], {type: mimeString});
            link.href = URL.createObjectURL(blob);
            
            const date = new Date(timestamp);
            link.download = `snap-${date.getTime()}.png`;
        } catch(e) {
            console.error("Download fallback", e);
            link.href = dataUrl;
            link.download = `snap-${timestamp}.png`;
        }
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // --- Gallery Toggle ---
    function openGallery() {
        galleryDrawer.classList.remove('translate-y-full');
        galleryOverlay.classList.remove('hidden');
        setTimeout(() => galleryOverlay.classList.remove('opacity-0'), 10);
    }

    function closeGallery() {
        galleryDrawer.classList.add('translate-y-full');
        galleryOverlay.classList.add('opacity-0');
        setTimeout(() => galleryOverlay.classList.add('hidden'), 300);
    }

    viewGalleryBtn.addEventListener('click', openGallery);
    closeGalleryBtn.addEventListener('click', closeGallery);
    galleryOverlay.addEventListener('click', closeGallery);

    // --- About Modal Functions ---
    function openAbout() {
        aboutModal.classList.remove('hidden');
    }

    function closeAbout() {
        aboutModal.classList.add('hidden');
    }

    aboutTrigger.addEventListener('click', openAbout);
    closeAboutBtn.addEventListener('click', closeAbout);
    aboutModal.addEventListener('click', (e) => {
        if (e.target === aboutModal) closeAbout();
    });

    // Start
    initCamera();
});
