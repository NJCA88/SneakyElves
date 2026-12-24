// A wrapped Christmas present drawn with CSS: lid, box, ribbons and a bow.
// `paper` comes from paperForGift() in utils/virtualGifts.js.
export default function WrappedPresent({ paper, className = '' }) {
    const { paper: background, ribbon, bow } = paper;
    return (
        <div className={`relative w-full aspect-square ${className}`} aria-hidden="true">
            {/* Bow */}
            <div className="absolute left-1/2 top-[4%] -translate-x-1/2 w-[46%] h-[20%] z-20">
                <span
                    className="absolute left-[4%] top-[10%] w-[46%] h-[80%] rounded-[50%] border-[3px] border-black/10 rotate-[-24deg] shadow-sm"
                    style={{ background: bow }}
                />
                <span
                    className="absolute right-[4%] top-[10%] w-[46%] h-[80%] rounded-[50%] border-[3px] border-black/10 rotate-[24deg] shadow-sm"
                    style={{ background: bow }}
                />
                <span
                    className="absolute left-1/2 top-[30%] -translate-x-1/2 w-[22%] h-[56%] rounded-md border-2 border-black/10 shadow"
                    style={{ background: ribbon }}
                />
            </div>

            {/* Lid */}
            <div
                className="absolute left-[4%] right-[4%] top-[20%] h-[18%] rounded-md shadow-md z-10 overflow-hidden"
                style={{ background }}
            >
                <div className="absolute inset-0 bg-gradient-to-b from-white/25 to-black/10" />
                <div className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-[14%]" style={{ background: ribbon }} />
            </div>

            {/* Box */}
            <div
                className="absolute left-[9%] right-[9%] top-[36%] bottom-[2%] rounded-b-lg shadow-lg overflow-hidden"
                style={{ background }}
            >
                <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/10" />
                <div className="absolute left-1/2 -translate-x-1/2 top-0 bottom-0 w-[15%]" style={{ background: ribbon }} />
            </div>
        </div>
    );
}
