import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faPlus,
  faMagnifyingGlass,
  faTrashCan,
  faFileLines,
  faXmark,
  faWandMagicSparkles,
} from '@fortawesome/free-solid-svg-icons';

function getDateGroup(timestamp) {
  const now = new Date();
  const date = new Date(timestamp);

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const time = date.getTime();

  if (time >= startOfToday) return 'TODAY';
  if (time >= startOfYesterday) return 'YESTERDAY';
  return 'EARLIER';
}

function AiSidebar({
  conversations,
  activeConversationId,
  searchQuery,
  onSearchChange,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onCloseMobile,
}) {
  const trimmed = searchQuery.trim().toLowerCase();
  const filtered = trimmed
    ? conversations.filter(
        (c) =>
          c.title.toLowerCase().includes(trimmed) ||
          (c.document?.name && c.document.name.toLowerCase().includes(trimmed))
      )
    : conversations;

  const grouped = filtered.reduce((acc, conv) => {
    const group = getDateGroup(conv.updatedAt || conv.createdAt);
    if (!acc[group]) acc[group] = [];
    acc[group].push(conv);
    return acc;
  }, {});

  const groupOrder = ['TODAY', 'YESTERDAY', 'EARLIER'];

  return (
    <aside className="flex flex-col h-full w-full bg-[rgba(33,37,45,255)] border-r border-gray-700/60 text-left select-none">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[rgba(192,52,48,255)] flex items-center justify-center flex-shrink-0 shadow">
            <FontAwesomeIcon icon={faWandMagicSparkles} className="text-white text-sm" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold tracking-wider text-white uppercase truncate">
              AI Studio
            </h2>
            <p className="text-[11px] text-gray-400 truncate">Ask &amp; Chat with Docs</p>
          </div>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden w-8 h-8 rounded-full bg-[rgba(41,45,54,255)] hover:bg-[rgb(56,59,68)] flex items-center justify-center text-gray-300 transition"
            aria-label="Close conversation sidebar"
          >
            <FontAwesomeIcon icon={faXmark} className="text-sm" />
          </button>
        )}
      </div>

      {/* Search */}
      <div className="px-4 pb-3">
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search for conversation"
            className="w-full bg-[rgba(41,45,54,255)] border border-gray-700/70 focus:border-[rgba(192,52,48,0.8)] rounded-xl pl-3.5 pr-9 py-2 text-xs text-white placeholder-gray-400 outline-none transition"
          />
          <FontAwesomeIcon
            icon={faMagnifyingGlass}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs pointer-events-none"
          />
        </div>
      </div>

      {/* New Conversation Button */}
      <div className="px-4 pb-4">
        <button
          type="button"
          onClick={onNewConversation}
          className="w-full flex items-center justify-center gap-2 bg-[rgba(192,52,48,255)] hover:bg-[#a82c28] text-white font-semibold text-xs py-2.5 px-4 rounded-xl shadow-md transition active:scale-[0.99]"
        >
          <FontAwesomeIcon icon={faPlus} className="text-xs" />
          <span>New Conversation</span>
        </button>
      </div>

      {/* Grouped Conversation List */}
      <div className="flex-1 overflow-y-auto px-3 pb-20 md:pb-4 space-y-5">
        {filtered.length === 0 ? (
          <div className="text-center py-8 px-3">
            <p className="text-xs text-gray-400">
              {searchQuery.trim()
                ? 'No conversations match your search.'
                : 'No conversations yet.'}
            </p>
          </div>
        ) : (
          groupOrder.map((group) => {
            const items = grouped[group];
            if (!items || items.length === 0) return null;

            return (
              <div key={group}>
                <p className="px-2 mb-2 text-[10px] font-bold tracking-widest text-gray-400 uppercase">
                  {group}
                </p>
                <div className="space-y-1">
                  {items.map((conv) => {
                    const isActive = conv.id === activeConversationId;
                    return (
                      <div
                        key={conv.id}
                        onClick={() => onSelectConversation(conv.id)}
                        className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition ${
                          isActive
                            ? 'bg-[rgb(56,59,68)] text-white shadow-sm border border-gray-600/60'
                            : 'text-gray-300 hover:bg-[rgba(41,45,54,255)] hover:text-white border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          {conv.document && (
                            <FontAwesomeIcon
                              icon={faFileLines}
                              className={`text-[11px] flex-shrink-0 ${
                                isActive ? 'text-[rgba(192,52,48,255)]' : 'text-gray-400'
                              }`}
                              title={`Attached: ${conv.document.name}`}
                            />
                          )}
                          <span className="text-xs font-medium truncate">{conv.title}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteConversation(conv.id);
                          }}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-gray-400 hover:text-red-400 p-1 rounded transition flex-shrink-0"
                          title="Delete conversation"
                          aria-label={`Delete ${conv.title}`}
                        >
                          <FontAwesomeIcon icon={faTrashCan} className="text-[11px]" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

export default AiSidebar;
