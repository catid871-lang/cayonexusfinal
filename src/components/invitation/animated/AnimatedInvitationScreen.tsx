import React, { useState } from 'react';
import {
  PLACEHOLDER_CONTENT,
  type WeddingAnimationContent,
} from './animationConfig';
import {
  DoubleHeartOrnament,
  FiligreeHeartOrnament,
  PlaceholderQrSvg,
  ThinCircleClockIcon,
  ThinCirclePinIcon,
  ThinCircleRoadIcon,
  TwoGlassesOutlineIcon,
} from './AnimatedOrnaments';
import { AnimatedWeddingHero } from './AnimatedWeddingHero';
import { FixedBackdrop } from './FixedBackdrop';
import { FloatingWhatsAppButton } from './FloatingWhatsAppButton';
import { ScrollRevealCard, ScrollRevealItem } from './ScrollRevealCard';

export interface AnimatedInvitationScreenProps {
  /** Active ou désactive la boucle d'intro du Hero (true par défaut) */
  loop?: boolean;
  /** Contenu et images configurables (placeholders par défaut) */
  content?: Partial<WeddingAnimationContent>;
}

/**
 * Écran complet assemblé (Couches 0 à 3) :
 * - Couche 0 : FixedBackdrop (Photo B immobile plein écran)
 * - Couche 1 : AnimatedWeddingHero (Photo A + boucle d'intro + défilement normal)
 * - Couche 2 : 4 cartes de contenu placeholder révélées au scroll (espacées de 30 px)
 * - Couche 3 : FloatingWhatsAppButton (toujours au-dessus)
 */
export const AnimatedInvitationScreen: React.FC<AnimatedInvitationScreenProps> = ({
  loop = true,
  content: customContent,
}) => {
  const c: WeddingAnimationContent = { ...PLACEHOLDER_CONTENT, ...customContent };

  const [confirmed, setConfirmed] = useState(false);
  const [selectedDrinks, setSelectedDrinks] = useState<string[]>([]);

  const toggleDrink = (label: string) => {
    setSelectedDrinks((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
    );
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-clip">
      {/* Couche 0 : Fond fixe plein écran (Photo B) */}
      <FixedBackdrop photoBUrl={c.photoBUrl} preloadPhotoAUrl={c.photoAUrl} />

      {/* Colonne portrait centrée (cible mobile 360 px, défilement naturel sans scroll-snap) */}
      <main className="relative mx-auto w-full max-w-[360px] pb-12">
        {/* Couche 1 : Section Hero animée (100 % hauteur d'écran) */}
        <AnimatedWeddingHero
          loop={loop}
          photoAUrl={c.photoAUrl}
          heroTitle={c.heroTitle}
          firstPartnerFirstName={c.firstPartnerFirstName}
          firstPartnerLastName={c.firstPartnerLastName}
          secondPartnerFirstName={c.secondPartnerFirstName}
          secondPartnerLastName={c.secondPartnerLastName}
          eventDateLabel={c.eventDateLabel}
          guestNamePlaceholder={c.guestNamePlaceholder}
        />

        {/* Couche 2 : Cartes de contenu translucides espacées de 30 px */}
        <div className="mt-[30px] flex flex-col gap-[30px]">
          {/* 1. Carte « message » */}
          <ScrollRevealCard className="text-center">
            <ScrollRevealItem order={0}>
              <h2
                className="text-[22px] font-semibold text-[#333333]"
                style={{ fontFamily: '"Poppins", sans-serif' }}
              >
                {c.guestNamePlaceholder}
              </h2>
              <div className="mt-1 flex justify-center">
                <FiligreeHeartOrnament color="#1A1A1A" width={215} />
              </div>
            </ScrollRevealItem>

            <ScrollRevealItem order={1}>
              <p
                className="mt-4 text-[14px] font-light leading-[1.5] text-[#333333]"
                style={{ fontFamily: '"Poppins", sans-serif' }}
              >
                {c.messageBody}
              </p>
            </ScrollRevealItem>
          </ScrollRevealCard>

          {/* 2. Carte « Soirée » avec deux traits verticaux noirs épais (4 px) */}
          <ScrollRevealCard className="px-3 py-8 text-center">
            <div className="border-x-[4px] border-[#111111] px-3 py-4">
              <ScrollRevealItem order={0}>
                <h2
                  className="text-[54px] leading-[0.88] font-normal text-[#111111]"
                  style={{ fontFamily: '"Great Vibes", cursive' }}
                >
                  {c.soireeTitle}
                </h2>
                <p
                  className="mt-1 text-[16px] font-bold text-[#111111]"
                  style={{ fontFamily: '"Times New Roman", Times, serif' }}
                >
                  {c.soireeSubtitle}
                </p>
                <div className="mt-1.5 mb-5">
                  <DoubleHeartOrnament color="#111111" width={220} />
                </div>
              </ScrollRevealItem>

              <div className="mx-auto max-w-[285px] space-y-5 text-left">
                <ScrollRevealItem order={1}>
                  <div className="flex items-stretch gap-2.5">
                    <div className="shrink-0 flex items-center border-r border-[#111111] pr-2.5">
                      <ThinCircleClockIcon />
                    </div>
                    <div className="flex flex-col justify-center">
                      <span
                        className="text-[14px]"
                        style={{ fontFamily: '"Times New Roman", Times, serif' }}
                      >
                        Heure :
                      </span>
                      <span
                        className="text-[22px] font-bold leading-tight"
                        style={{ fontFamily: '"Times New Roman", Times, serif' }}
                      >
                        {c.soireeTime}
                      </span>
                    </div>
                  </div>
                </ScrollRevealItem>

                <ScrollRevealItem order={2}>
                  <div className="flex items-stretch gap-2.5">
                    <div className="shrink-0 flex items-center border-r border-[#111111] pr-2.5">
                      <ThinCirclePinIcon />
                    </div>
                    <div className="flex flex-col justify-center">
                      <span
                        className="text-[14px]"
                        style={{ fontFamily: '"Times New Roman", Times, serif' }}
                      >
                        Adresse :
                      </span>
                      <span
                        className="mt-0.5 text-[12px] font-bold leading-snug"
                        style={{ fontFamily: '"Times New Roman", Times, serif' }}
                      >
                        {c.soireeAddressTitle}
                      </span>
                      <span
                        className="text-[12px] leading-snug whitespace-pre-line"
                        style={{ fontFamily: '"Times New Roman", Times, serif' }}
                      >
                        {c.soireeAddressLines}
                      </span>
                    </div>
                  </div>
                </ScrollRevealItem>

                <ScrollRevealItem order={3}>
                  <div className="flex items-stretch gap-2.5">
                    <div className="shrink-0 flex items-center border-r border-[#111111] pr-2.5">
                      <ThinCircleRoadIcon />
                    </div>
                    <div className="flex flex-col justify-center">
                      <span
                        className="text-[14px]"
                        style={{ fontFamily: '"Times New Roman", Times, serif' }}
                      >
                        Référence :
                      </span>
                      <span
                        className="mt-0.5 text-[12.5px] leading-snug"
                        style={{ fontFamily: '"Times New Roman", Times, serif' }}
                      >
                        {c.soireeReference}
                      </span>
                    </div>
                  </div>
                </ScrollRevealItem>
              </div>
            </div>
          </ScrollRevealCard>

          {/* 3. Carte « TABLE » en deux colonnes */}
          <ScrollRevealCard className="text-center">
            <ScrollRevealItem order={0}>
              <h2
                className="text-[21px] font-semibold text-[#333333]"
                style={{ fontFamily: '"Poppins", sans-serif' }}
              >
                {c.tableTitle}
              </h2>
              <div className="mt-1 mb-5 flex justify-center">
                <FiligreeHeartOrnament color="#1A1A1A" width={215} />
              </div>
            </ScrollRevealItem>

            <ScrollRevealItem order={1}>
              <div className="grid grid-cols-2 items-stretch">
                {/* Colonne gauche */}
                <div className="flex flex-col items-center justify-between border-r-[3px] border-[#111111] pr-2.5">
                  <p
                    className="text-[12px] font-semibold underline underline-offset-4 leading-snug text-[#333333]"
                    style={{ fontFamily: '"Poppins", sans-serif' }}
                  >
                    Confirmez votre présence
                  </p>

                  <label
                    className="my-4 inline-flex items-center gap-2 text-[13px] text-[#333333] cursor-pointer"
                    style={{ fontFamily: '"Poppins", sans-serif' }}
                  >
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(e) => setConfirmed(e.target.checked)}
                      className="h-4 w-4 accent-[#F6BE63]"
                    />
                    <span>Je confirme</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setConfirmed(true)}
                    className="rounded-full bg-[#F6BE63] px-5 py-2 text-[12.5px] font-bold text-[#333333] cursor-pointer"
                    style={{ fontFamily: '"Poppins", sans-serif' }}
                  >
                    {confirmed ? 'Confirmé' : 'Valider'}
                  </button>
                </div>

                {/* Colonne droite */}
                <div className="flex flex-col items-center justify-between pl-2.5">
                  <p
                    className="text-[12px] font-semibold underline underline-offset-4 leading-snug text-[#333333]"
                    style={{ fontFamily: '"Poppins", sans-serif' }}
                  >
                    Présentez ce QR à l’entrée
                  </p>

                  <div className="my-3 shadow-sm">
                    <PlaceholderQrSvg size={96} />
                  </div>

                  <button
                    type="button"
                    className="rounded-full bg-[#F6BE63] px-5 py-2 text-[12.5px] font-bold text-[#333333] cursor-pointer"
                    style={{ fontFamily: '"Poppins", sans-serif' }}
                  >
                    Télécharger
                  </button>
                </div>
              </div>
            </ScrollRevealItem>
          </ScrollRevealCard>

          {/* 4. Carte « Boissons » */}
          <ScrollRevealCard className="text-center">
            <ScrollRevealItem order={0}>
              <TwoGlassesOutlineIcon />
              <div className="mt-1 mb-5 flex justify-center">
                <FiligreeHeartOrnament color="#1A1A1A" width={215} />
              </div>
            </ScrollRevealItem>

            <ScrollRevealItem order={1}>
              <div className="grid grid-cols-2 items-stretch text-left">
                <div className="border-r-[3px] border-[#111111] pr-2.5">
                  <h3
                    className="mb-3 text-center text-[13px] font-semibold text-[#333333]"
                    style={{ fontFamily: '"Poppins", sans-serif' }}
                  >
                    Sans alcool
                  </h3>
                  <div className="space-y-2">
                    {c.drinksNonAlcoholic.map((drink) => (
                      <label
                        key={drink}
                        className="flex items-center gap-2 text-[12px] text-[#333333] cursor-pointer"
                        style={{ fontFamily: '"Poppins", sans-serif' }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedDrinks.includes(drink)}
                          onChange={() => toggleDrink(drink)}
                          className="h-3.5 w-3.5 accent-[#F6BE63]"
                        />
                        <span>{drink}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="pl-2.5">
                  <h3
                    className="mb-3 text-center text-[13px] font-semibold text-[#333333]"
                    style={{ fontFamily: '"Poppins", sans-serif' }}
                  >
                    Avec alcool
                  </h3>
                  <div className="space-y-2">
                    {c.drinksAlcoholic.map((drink) => (
                      <label
                        key={drink}
                        className="flex items-center gap-2 text-[12px] text-[#333333] cursor-pointer"
                        style={{ fontFamily: '"Poppins", sans-serif' }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedDrinks.includes(drink)}
                          onChange={() => toggleDrink(drink)}
                          className="h-3.5 w-3.5 accent-[#F6BE63]"
                        />
                        <span>{drink}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </ScrollRevealItem>
          </ScrollRevealCard>
        </div>
      </main>

      {/* Couche 3 : Bouton WhatsApp flottant toujours au-dessus */}
      <FloatingWhatsAppButton href={c.whatsappUrl} />
    </div>
  );
};
