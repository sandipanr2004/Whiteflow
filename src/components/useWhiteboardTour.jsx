import { useEffect, useRef } from 'react';
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';

const TOUR_VIDEO_URL = 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260424_064411_9e9d7f84-9277-41f4-ab10-59172d89e6be.mp4';

// Preload globally so it's ready when the tour starts
let cachedVideo = null;
if (typeof window !== 'undefined') {
  cachedVideo = document.createElement('video');
  cachedVideo.src = TOUR_VIDEO_URL;
  cachedVideo.preload = 'auto';
  cachedVideo.muted = true;
  cachedVideo.playsInline = true;
  cachedVideo.crossOrigin = 'anonymous';
}

export const useWhiteboardTour = (editor, isDemo, persistenceKey) => {
  const tourStarted = useRef(false);
  const driverInstance = useRef(null);

  const startTour = (force = false) => {
    // If not forced and already seen, return
    if (!force && localStorage.getItem('has_seen_whiteboard_tour')) return;
    
    console.log('Starting Whiteboard Tour!');

    // Create a floating video container that precisely tracks the driver.js popover
    const videoBg = document.createElement('div');
    videoBg.style.position = 'absolute'; // Absolute relative to the popover!
    videoBg.style.top = '0';
    videoBg.style.left = '0';
    videoBg.style.width = '100%';
    videoBg.style.height = '100%';
    videoBg.style.zIndex = '-1'; 
    videoBg.style.borderRadius = '16px';
    videoBg.style.overflow = 'hidden';
    videoBg.style.opacity = '1';
    
    const video = cachedVideo || document.createElement('video');
    if (!cachedVideo) {
      video.src = TOUR_VIDEO_URL;
      video.preload = 'auto';
      video.muted = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';
    }
    video.loop = true;
    video.autoplay = true;
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'cover';
    
    videoBg.appendChild(video);
    
    try {
      const tour = driver({
        showProgress: true,
        animate: true,
        onPopoverRender: (popover) => {
            // Driver.js v1 provides the popover DOM elements in this hook natively!
            // We can safely inject the video exactly when the popover is rendered without 
            // any tracking hacks or infinite mutation loops!
            const wrapper = popover?.wrapper || document.querySelector('.driver-popover');
            if (wrapper && !wrapper.contains(videoBg)) {
                wrapper.insertBefore(videoBg, wrapper.firstChild);
            }
            if (video.paused) {
                video.play().catch(() => {});
            }
        },
        steps: [
          {
            popover: {
              title: 'Welcome to the Whiteboard!',
              description: 'Let us take a quick tour of the features available to you.',
            }
          },
          {
            element: '.tlui-menu-zone',
            popover: {
              title: 'Main Menu',
              description: 'Access basic operations like Exporting to PDF or Image here.',
              side: 'right',
              align: 'start'
            }
          },
          {
            element: '.tlui-layout__bottom',
            popover: {
              title: 'Drawing Tools',
              description: 'Select different tools here: Pen, Eraser, Text, Shapes, and more. Use the Hand tool to pan around the infinite canvas.',
              side: 'top',
              align: 'center'
            }
          },
          {
            element: '#tour-board-settings',
            popover: {
              title: 'Board Pattern',
              description: 'Change the background pattern of the board (Grid, Dots, or Blank).',
              side: 'right',
              align: 'end'
            }
          },
          {
            element: '#tour-theme-settings',
            popover: {
              title: 'Board Theme',
              description: 'Switch between different board colors like Classic Whiteboard, Greenboard, or Blackboard.',
              side: 'right',
              align: 'end'
            }
          },
          {
            element: '#tour-share-settings',
            popover: {
              title: 'Collaboration',
              description: 'Invite others to collaborate in real-time and see who is currently in the room.',
              side: 'bottom',
              align: 'end'
            }
          },
          {
            element: '#tour-save-button',
            popover: {
              title: 'Save Your Progress',
              description: 'Don\'t forget to save your board to your dashboard so you can access it later!',
              side: 'left',
              align: 'end'
            }
          },
          {
            popover: {
              title: 'You are ready!',
              description: 'Happy collaborating! You can move around the canvas by holding Space and dragging.',
            }
          }
        ],
        onDestroyStarted: () => {
          // Safely tear down the floating video tracking
          video.pause();
          if (videoBg.parentNode) videoBg.parentNode.removeChild(videoBg);

          localStorage.setItem('has_seen_whiteboard_tour', 'true');
          tourStarted.current = false;
          tour.destroy();
        },
      });

      driverInstance.current = tour;
      tour.drive();
    } catch (e) {
      console.error('Driver.js failed to start:', e);
      alert('Could not start tutorial: ' + e.message);
    }
  };

  // Expose unconditionally so the button ALWAYS works
  useEffect(() => {
    window.startWhiteboardTour = () => startTour(true);
    return () => {
      delete window.startWhiteboardTour;
    };
  }, []);

  useEffect(() => {
    // Only run if editor is ready
    if (!editor) return;
    
    // Don't show auto-tour in demo mode or view-only mode
    if (isDemo || sessionStorage.getItem(`board_access_${persistenceKey}`) === 'VIEW_ONLY') return;

    // tourStarted prevents the auto-trigger from firing multiple times
    if (tourStarted.current) return;
    tourStarted.current = true;

    // Auto-start tour after UI settles
    const timeout = setTimeout(() => {
      startTour(false);
    }, 1500);

    return () => {
      clearTimeout(timeout);
    };
  }, [editor, isDemo, persistenceKey]);
};
