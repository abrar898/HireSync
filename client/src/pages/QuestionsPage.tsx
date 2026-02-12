import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Plus, Tag, BarChart2 } from 'lucide-react';
import { questionsApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Question } from '@/types';

const difficultyColors: Record<string, string> = {
  easy: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
  medium: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300',
  hard: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
};

export function QuestionsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const { data, isLoading } = useQuery({
    queryKey: ['questions', difficultyFilter, selectedTags],
    queryFn: () =>
      questionsApi.list({
        difficulty: difficultyFilter || undefined,
        tags: selectedTags.length > 0 ? selectedTags : undefined,
      }),
    select: (res) => res.data,
  });

  const questions = (data?.questions || data?.data || []) as Question[];
  const filteredQuestions = questions.filter((q) =>
    q.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Get unique tags from questions
  const allTags = Array.from(
    new Set(questions.flatMap((q) => q.tags || []))
  ).sort();

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Question Bank</h1>
          <p className="text-muted-foreground">
            Browse and manage interview questions
          </p>
        </div>
        <button className="btn-primary">
          <Plus className="mr-2 h-4 w-4" />
          Add Question
        </button>
      </div>

      {/* Filters */}
      <div className="mb-6 space-y-4">
        <div className="flex flex-wrap gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search questions..."
              className="input pl-10"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <select
            className="input w-40"
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
          >
            <option value="">All Difficulties</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </div>

        {/* Tags */}
        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Tag className="h-4 w-4 text-muted-foreground" />
            {allTags.map((tag) => (
              <button
                key={tag}
                className={cn(
                  'badge cursor-pointer',
                  selectedTags.includes(tag)
                    ? 'badge-default'
                    : 'badge-outline hover:bg-accent'
                )}
                onClick={() => toggleTag(tag)}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Questions List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="card p-12 text-center">
          <BarChart2 className="mx-auto h-12 w-12 text-muted-foreground" />
          <h3 className="mt-4 text-lg font-semibold">No questions found</h3>
          <p className="mt-2 text-muted-foreground">
            {searchQuery || difficultyFilter || selectedTags.length > 0
              ? 'Try adjusting your filters'
              : 'Add your first question to get started'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredQuestions.map((question) => (
            <div
              key={question.id}
              className="card cursor-pointer p-4 transition-colors hover:bg-accent/50"
            >
              <div className="mb-2 flex items-start justify-between">
                <h3 className="font-semibold">{question.title}</h3>
                <span
                  className={cn(
                    'badge ml-2 flex-shrink-0',
                    difficultyColors[question.difficulty]
                  )}
                >
                  {question.difficulty}
                </span>
              </div>
              <p className="mb-3 line-clamp-2 text-sm text-muted-foreground">
                {question.description}
              </p>
              {question.tags && question.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {question.tags.slice(0, 3).map((tag) => (
                    <span key={tag} className="badge badge-outline text-xs">
                      {tag}
                    </span>
                  ))}
                  {question.tags.length > 3 && (
                    <span className="text-xs text-muted-foreground">
                      +{question.tags.length - 3} more
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
