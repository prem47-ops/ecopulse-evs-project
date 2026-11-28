import React, { useEffect } from 'react';

export default function AutoTranslate() {
    useEffect(() => {
        // Prevent duplicate script injection in React StrictMode
        if (document.getElementById('google-translate-script')) return;

        window.googleTranslateElementInit = () => {
            new window.google.translate.TranslateElement(
                {
                    pageLanguage: 'en',
                    includedLanguages: 'en,mr,hi', // English, Marathi, Hindi (remove this line to allow all 100+ languages)
                    layout: window.google.translate.TranslateElement.InlineLayout.SIMPLE,
                    autoDisplay: false,
                },
                'google_translate_element'
            );
        };

        const script = document.createElement('script');
        script.id = 'google-translate-script';
        script.src =
            'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
        script.async = true;
        document.body.appendChild(script);
    }, []);

    return (
        <div className="inline-flex items-center leading-none">
            <div id="google_translate_element" />
        </div>
    );
}